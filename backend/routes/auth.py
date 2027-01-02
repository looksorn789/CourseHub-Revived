import logging
import re
import secrets
import datetime

from flask import Blueprint, request, jsonify, current_app
from chat_socket import disconnect_user
from utils.account_deletion import erase_user_data, leave_deleted_user
from utils.auth_security import code_emails, end_sessions, password_attempts
from utils.cache import hidden_forums as hidden_forums_cache
from utils.cache import popular_tags as popular_tags_cache
from utils.cache import user_ids as user_id_cache
from flask_bcrypt import generate_password_hash
from flask_jwt_extended import get_jwt_identity, jwt_required
import boto3
from botocore.exceptions import ClientError
from gotrue.errors import AuthApiError
import requests

from pymongo.errors import PyMongoError

from models.user import UserModel

from itsdangerous import BadData, URLSafeTimedSerializer

auth_bp = Blueprint("auth_bp", __name__)

CODE_LIFETIME = datetime.timedelta(minutes=10)
# Asking again sooner than this doesn't send another email.
CODE_RESEND_DELAY = datetime.timedelta(seconds=60)
# Wrong guesses before a code stops working and a new one is needed.
MAX_CODE_ATTEMPTS = 5
# HTTP status for each _authenticate outcome.
AUTH_STATUS = {"ok": 200, "unverified": 403, "invalid": 401, "limited": 429, "error": 500}


def _clean_email(data):
    """Emails are stored in lowercase, so look them up that way too."""
    return (data.get("email") or "").strip().lower()


def _new_verification_code():
    code = f"{secrets.randbelow(10**6):06d}"
    return code, datetime.datetime.utcnow() + CODE_LIFETIME


def _authenticate(user, email, password):
    """Check the password with Supabase. Returns (outcome, body).

    Outcomes: "ok" (body is the session), "unverified" (right password, email
    not confirmed yet), "invalid" (wrong password), "limited" (too many wrong
    passwords lately) and "error". Supabase checks the password first, so
    "unverified" is only ever told to the owner.
    """
    if not password_attempts.allow(email):
        return "limited", {
            "message": "Too many sign-in attempts. Please wait 15 minutes and try again."
        }
    try:
        response = current_app.supabase.auth.sign_in_with_password(
            {"email": email, "password": password}
        )
        password_attempts.reset(email)
        return "ok", {
            "jwt_token": response.session.access_token,
            "user_id": str(user["_id"]),
            "username": user["username"],
            "email": user["email"],
            "profile_completed": user.get("profile_completed", False),
        }
    except AuthApiError as e:
        if e.status == 400:
            if e.code == "email_not_confirmed" or "not confirmed" in e.message.lower():
                password_attempts.reset(email)
                return "unverified", {
                    "code": "email_not_verified",
                    "message": "Please verify your email to continue.",
                }
            return "invalid", {"message": "Incorrect email or password."}
        print(f"Error in sign-in process: {e}")
        password_attempts.undo(email)
        return "error", {"message": str(e)}
    except Exception as e:
        print(f"Error in sign-in process: {e}")
        password_attempts.undo(email)
        return "error", {"message": str(e)}


@auth_bp.route("/signup", methods=["POST"])
def signup():
    data = request.get_json()
    username = data.get("username")
    email = _clean_email(data)
    password = data.get("password")
    first_name = data.get("first_name")
    last_name = data.get("last_name")

    if not all([username, email, password]):
        return jsonify({"message": "Username, email, and password are required"}), 400

    user_model = UserModel(current_app.db, current_app.supabase)

    # Check if user already exists in MongoDB
    existing_user = user_model.find_by_email(email)
    if existing_user:
        # Same email and password: carry on with the account they already have.
        outcome, body = _authenticate(existing_user, email, password)
        if outcome != "invalid":
            return jsonify(body), AUTH_STATUS[outcome]
        return (
            jsonify(
                {
                    "message": "An account with this email already exists. "
                    "Sign in or reset your password."
                }
            ),
            409,
        )

    # Check before creating the Supabase login: failing after that would leave
    # a login without a user, and the email could never sign up again.
    if not re.match(UserModel.EMAIL_PATTERN, email):
        return jsonify({"message": "Invalid email format"}), 400
    if not re.match(UserModel.USERNAME_PATTERN, username):
        return (
            jsonify(
                {
                    "message": "Username must be 3-20 characters: letters, "
                    "numbers and underscores only"
                }
            ),
            400,
        )
    if user_model.username_taken(username):
        return jsonify({"message": "That username is already taken"}), 409

    verification_code, verification_code_expiry = _new_verification_code()

    # Send verification code via Amazon SES
    if not send_verification_email(email, verification_code):
        return jsonify({"message": "Failed to send verification email"}), 500

    # Create user in Supabase using Admin API
    try:
        supabase_url = current_app.config["SUPABASE_URL"]
        supabase_key = current_app.config["SUPABASE_KEY"]

        headers = {
            "apikey": supabase_key,
            "Authorization": f"Bearer {supabase_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "email": email,
            "password": password,
            "email_confirm": False,
            "user_metadata": {
                "username": username,
                "first_name": first_name,
                "last_name": last_name,
            },
        }
        response = requests.post(
            f"{supabase_url}/auth/v1/admin/users",
            headers=headers,
            json=payload,
            timeout=10,
        )
        if response.status_code != 200:
            return (
                jsonify(
                    {
                        "message": "Error creating user in Supabase",
                        "details": response.text,
                    }
                ),
                400,
            )
        supabase_user = response.json()
        supabase_user_id = supabase_user["id"]
    except Exception as e:
        return (
            jsonify({"message": "Error creating user in Supabase", "details": str(e)}),
            500,
        )

    # Store user data in MongoDB
    try:
        user_id, error = user_model.create_user(
            email=email,
            username=username,
            supabase_user_id=supabase_user_id,
            verified=False,
            verification_code=verification_code,
            verification_code_expiry=verification_code_expiry,
        )

        if error:
            return (
                jsonify(
                    {"message": "Error creating user in MongoDB", "details": error}
                ),
                500,
            )

    except Exception as e:
        return jsonify({"message": "Unexpected error", "details": str(e)}), 500

    return (
        jsonify(
            {
                "message": "User created, verification code sent to email",
                "user_id": str(user_id),
            }
        ),
        201,
    )


def send_verification_email(email, code):
    SENDER = f"CourseHub <{current_app.config['EMAIL_FROM']}>"
    RECIPIENT = email
    AWS_REGION = current_app.config["AWS_REGION_NAME"]
    SUBJECT = "Your Verification Code"
    BODY_TEXT = f"Your verification code is: {code}"
    BODY_HTML = f"<html><body><p>Your verification code is: <strong>{code}</strong></p></body></html>"
    CHARSET = "UTF-8"

    client = boto3.client(
        "ses",
        aws_access_key_id=current_app.config["AWS_ACCESS_KEY_ID"],
        aws_secret_access_key=current_app.config["AWS_SECRET_ACCESS_KEY"],
        region_name=AWS_REGION,
    )

    try:
        _response = client.send_email(
            Destination={"ToAddresses": [RECIPIENT]},
            Message={
                "Body": {
                    "Html": {"Charset": CHARSET, "Data": BODY_HTML},
                    "Text": {"Charset": CHARSET, "Data": BODY_TEXT},
                },
                "Subject": {"Charset": CHARSET, "Data": SUBJECT},
            },
            Source=SENDER,
        )
        return True
    except ClientError as e:
        print(f"Error sending email: {e.response['Error']['Message']}")
        return False


@auth_bp.route("/verify-email", methods=["POST"])
def verify_email():
    data = request.get_json()
    email = _clean_email(data)
    code = data.get("code")

    if not all([email, code]):
        return jsonify({"message": "Email and verification code are required"}), 400

    user_collection = current_app.db["users"]

    try:
        # Find the user in MongoDB
        user = user_collection.find_one({"email": email})
    except PyMongoError as e:
        print("Error querying MongoDB:", str(e))
        return jsonify({"message": "Database error", "details": str(e)}), 500

    if not user:
        return jsonify({"message": "User not found"}), 404

    if user.get("verified"):
        return jsonify({"message": "Email already verified"}), 400

    # Count the try before checking it, so parallel guesses can't get past the
    # limit. Kept in the database so a restart doesn't give more guesses.
    try:
        user = user_collection.find_one_and_update(
            {
                "_id": user["_id"],
                "verification_attempts": {"$not": {"$gte": MAX_CODE_ATTEMPTS}},
            },
            {"$inc": {"verification_attempts": 1}},
        )
    except PyMongoError as e:
        print("Error updating MongoDB:", str(e))
        return jsonify({"message": "Database error"}), 500
    if not user:
        return (
            jsonify({"message": "Too many wrong codes. Please send a new code."}),
            429,
        )

    # Check if the verification code matches
    expected_code = user.get("verification_code")
    if not expected_code or not secrets.compare_digest(
        expected_code.encode(), str(code).encode()
    ):
        return jsonify({"message": "Invalid verification code"}), 400

    # Check if the verification code has expired
    if datetime.datetime.utcnow() > user["verification_code_expiry"]:
        return jsonify({"message": "Verification code expired"}), 400

    # Update user's email confirmation in Supabase
    try:
        supabase_url = current_app.config["SUPABASE_URL"]
        supabase_key = current_app.config["SUPABASE_KEY"]
        supabase_user_id = user.get("supabase_id")

        headers = {
            "apikey": supabase_key,
            "Authorization": f"Bearer {supabase_key}",
            "Content-Type": "application/json",
        }

        payload = {"email_confirm": True}

        # Update the email confirmation status in Supabase
        response = requests.put(
            f"{supabase_url}/auth/v1/admin/users/{supabase_user_id}",
            headers=headers,
            json=payload,
            timeout=10,
        )

        if response.status_code != 200:
            return (
                jsonify(
                    {
                        "message": "Error updating user in Supabase",
                        "details": response.text,
                    }
                ),
                400,
            )

    except Exception as e:
        print("Error updating Supabase:", str(e))
        return (
            jsonify({"message": "Error updating user in Supabase", "details": str(e)}),
            500,
        )

    # Update user in MongoDB
    try:
        _result = user_collection.update_one(
            {"email": email},
            {
                "$set": {"verified": True},
                "$unset": {
                    "verification_code": "",
                    "verification_code_expiry": "",
                    "verification_attempts": "",
                },
            },
        )
    except PyMongoError as e:
        print("Error updating MongoDB:", str(e))
        return jsonify({"message": "Database error", "details": str(e)}), 500

    return jsonify({"message": "Email verified successfully"}), 200


@auth_bp.route("/resend-verification", methods=["POST"])
def resend_verification():
    """Email a new code. Needs the password so nobody can spam someone else."""
    data = request.get_json()
    email = _clean_email(data)
    password = data.get("password")

    if not all([email, password]):
        return jsonify({"message": "Email and password are required"}), 400

    # Not find_by_email: it leaves out the code and turns _id into a string.
    users = current_app.db["users"]
    user = users.find_one({"email": email})
    if not user:
        return jsonify({"message": "User not found"}), 404

    outcome, body = _authenticate(user, email, password)
    if outcome == "invalid":
        return jsonify(body), 403  # not 401, which the site reads as signed out
    if outcome != "unverified":  # "ok" means already verified: just sign them in
        return jsonify(body), AUTH_STATUS[outcome]

    old_expiry = user.get("verification_code_expiry")
    if (
        user.get("verification_code")
        and old_expiry
        and old_expiry - datetime.datetime.utcnow() > CODE_LIFETIME - CODE_RESEND_DELAY
    ):
        if user.get("verification_attempts", 0) >= MAX_CODE_ATTEMPTS:
            return jsonify({"message": "Please wait a minute, then send a new code."}), 429
        return jsonify({"message": "We just sent you a code. Check your email."}), 200

    if not code_emails.allow(email):
        return jsonify({"message": "Too many codes sent. Please try again in an hour."}), 429
    code, expiry = _new_verification_code()
    if not send_verification_email(email, code):
        code_emails.undo(email)
        return jsonify({"message": "Failed to send verification email"}), 500
    users.update_one(
        {"_id": user["_id"]},
        {
            "$set": {
                "verified": False,
                "verification_code": code,
                "verification_code_expiry": expiry,
                "verification_attempts": 0,
            }
        },
    )
    return jsonify({"message": "Verification code sent"}), 200


@auth_bp.route("/signin", methods=["POST"])
def signin():
    data = request.get_json()
    email = _clean_email(data)
    password = data.get("password")

    if not all([email, password]):
        return jsonify({"message": "Email and password are required"}), 400

    # Find user in MongoDB
    user_model = UserModel(current_app.db, current_app.supabase)
    user = user_model.find_by_email(email)

    if not user:
        return jsonify({"message": "User not found"}), 404

    outcome, body = _authenticate(user, email, password)
    return jsonify(body), AUTH_STATUS[outcome]


def generate_reset_token(email):
    """A signed reset token. Saving its id makes earlier links stop working."""
    reset_id = secrets.token_urlsafe(16)
    current_app.db["users"].update_one(
        {"email": email}, {"$set": {"password_reset_id": reset_id}}
    )
    serializer = URLSafeTimedSerializer(current_app.config["SECRET_KEY"])
    return serializer.dumps([email, reset_id], salt="password-reset-salt")


def verify_reset_token(token, expiration=3600):
    """(email, reset id) from a token, or None if it's invalid or expired."""
    serializer = URLSafeTimedSerializer(current_app.config["SECRET_KEY"])
    try:
        email, reset_id = serializer.loads(
            token, salt="password-reset-salt", max_age=expiration
        )
        return email, reset_id
    except (BadData, ValueError) as e:  # ValueError: link from before reset ids
        logging.error("Error verifying reset token: %s", str(e))
        return None


def _restore_reset_link(user, reset_id):
    """Let the link be used again after a reset that didn't go through."""
    current_app.db["users"].update_one(
        {"_id": user["_id"], "password_reset_id": {"$exists": False}},
        {"$set": {"password_reset_id": reset_id}},
    )


@auth_bp.route("/request-reset-password", methods=["POST"])
def request_reset_password():
    data = request.get_json()
    email = _clean_email(data)

    if not email:
        return jsonify({"message": "Email is required"}), 400

    # Find user in MongoDB
    user_model = UserModel(current_app.db, current_app.supabase)
    user = user_model.find_by_email(email)

    if not user:
        return jsonify({"message": "User with this email does not exist"}), 404

    # Generate reset token
    reset_token = generate_reset_token(email)

    # Send the reset email with the token
    send_reset_email(email, reset_token)

    return jsonify({"message": "Password reset email sent"}), 200


def send_reset_email(email, token):
    SENDER = f"CourseHub <{current_app.config['EMAIL_FROM']}>"
    RECIPIENT = email
    AWS_REGION = current_app.config["AWS_REGION_NAME"]
    SUBJECT = "Password Reset Request"
    BODY_HTML = (
        f"<html><body><p>Click the link to reset your password: "
        f"<a href='{current_app.config['FRONTEND_URL']}/reset-password/{token}'>"
        "Reset Password</a></p></body></html>"
    )
    CHARSET = "UTF-8"

    client = boto3.client(
        "ses",
        aws_access_key_id=current_app.config["AWS_ACCESS_KEY_ID"],
        aws_secret_access_key=current_app.config["AWS_SECRET_ACCESS_KEY"],
        region_name=AWS_REGION,
    )

    try:
        # Sending the email
        client.send_email(
            Destination={"ToAddresses": [RECIPIENT]},
            Message={
                "Body": {"Html": {"Charset": CHARSET, "Data": BODY_HTML}},
                "Subject": {"Charset": CHARSET, "Data": SUBJECT},
            },
            Source=SENDER,
        )
    except ClientError as e:
        logging.error("Error sending email: %s", e.response["Error"]["Message"])


@auth_bp.route("/reset-password/<token>", methods=["POST"])
def reset_password(token):
    data = request.get_json()
    new_password = data.get("password")

    if not new_password:
        return jsonify({"message": "Password is required"}), 400

    # Verify the token
    verified = verify_reset_token(token)
    if not verified:
        return jsonify({"message": "Invalid or expired token"}), 400
    email, reset_id = verified

    # Use up the link in one step, so it can't work twice even in parallel.
    users = current_app.db["users"]
    user = users.find_one_and_update(
        {"email": email, "password_reset_id": reset_id},
        {"$unset": {"password_reset_id": ""}},
    )
    if not user:
        return jsonify({"message": "This link was already used or replaced by a newer one"}), 400

    # Update password in Supabase
    try:
        supabase_url = current_app.config["SUPABASE_URL"]
        supabase_key = current_app.config["SUPABASE_KEY"]
        supabase_user_id = user.get("supabase_id")

        headers = {
            "apikey": supabase_key,
            "Authorization": f"Bearer {supabase_key}",
            "Content-Type": "application/json",
        }

        payload = {"password": new_password}

        response = requests.put(
            f"{supabase_url}/auth/v1/admin/users/{supabase_user_id}",
            headers=headers,
            json=payload,
            timeout=10,
        )

        if response.status_code != 200:
            logging.error("Error updating password in Supabase: %s", response.text)
            _restore_reset_link(user, reset_id)
            return (
                jsonify(
                    {
                        "message": "Error updating password in Supabase",
                        "details": response.text,
                    }
                ),
                400,
            )

    except requests.exceptions.RequestException as e:
        logging.error("Error during Supabase request: %s", str(e))
        _restore_reset_link(user, reset_id)
        return (
            jsonify(
                {"message": "Error updating password in Supabase", "details": str(e)}
            ),
            500,
        )

    # Sign out everywhere, in case someone else knew the old password.
    end_sessions(supabase_user_id)
    disconnect_user(str(user["_id"]))
    password_attempts.reset(email)

    users.update_one(
        {"_id": user["_id"]},
        {"$set": {"password": generate_password_hash(new_password).decode("utf-8")}},
    )

    return jsonify({"message": "Password reset successfully"}), 200

@auth_bp.route("/delete_account", methods=["DELETE"])
@jwt_required()
def delete_account():
    """Delete the signed-in user's own account; see utils/account_deletion.py.

    Who to delete comes only from the access token. The body has the email, as
    the "type your email to confirm" check, and "delete_content": true to also
    delete what they wrote.
    """
    try:
        supabase_user_id = get_jwt_identity()
        user_model = UserModel(current_app.db, current_app.supabase)
        user = user_model.get_user_by_supabase_id(supabase_user_id) if supabase_user_id else None
        if not user:
            return jsonify({"message": "Account not found"}), 404

        body = request.get_json(silent=True) or {}
        email = _clean_email(body)
        if not email or email != (user.get("email") or "").strip().lower():
            return jsonify({"message": "That email doesn't match your account"}), 400

        # The user document is replaced last, so if anything fails they can still sign
        # in (or are still signed in) and try again to finish the job.
        erase_user_data(current_app.db, str(user["_id"]), body.get("delete_content") is True)

        # Email and password. 404 means an earlier try already removed them.
        supabase_key = current_app.config["SUPABASE_KEY"]
        response = requests.delete(
            f"{current_app.config['SUPABASE_URL']}/auth/v1/admin/users/{supabase_user_id}",
            headers={"apikey": supabase_key, "Authorization": f"Bearer {supabase_key}"},
            timeout=10,
        )
        if not response.ok and response.status_code != 404:
            logging.error("Supabase account deletion failed: %s %s", response.status_code, response.text)
            return jsonify({"message": "Couldn't delete your account. Please try again."}), 502

        leave_deleted_user(current_app.db, str(user["_id"]))
        disconnect_user(str(user["_id"]))
        for cache in (user_id_cache, hidden_forums_cache, popular_tags_cache):
            cache.clear()
        return jsonify({"message": "Account deleted successfully"}), 200

    except Exception as e:
        logging.error("Error deleting account: %s", str(e))
        return jsonify({"message": "Couldn't delete your account. Please try again."}), 500
