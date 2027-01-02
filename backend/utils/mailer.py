"""Plain emails through Amazon SES, sent from our own verified address."""
import boto3
from flask import current_app


def send_email(recipient: str, subject: str, text: str, reply_to: str = None) -> None:
    """Raises if it can't be sent.

    To stay out of spam it's always From our own domain, which is signed and
    checked by SES; the person who asked only goes in Reply-To.
    """
    config = current_app.config
    client = boto3.client(
        "ses",
        aws_access_key_id=config["AWS_ACCESS_KEY_ID"],
        aws_secret_access_key=config["AWS_SECRET_ACCESS_KEY"],
        region_name=config["AWS_REGION_NAME"],
    )
    client.send_email(
        Source=f"CourseHub <{config['EMAIL_FROM']}>",
        Destination={"ToAddresses": [recipient]},
        ReplyToAddresses=[reply_to] if reply_to else [],
        Message={
            "Subject": {"Charset": "UTF-8", "Data": subject},
            "Body": {"Text": {"Charset": "UTF-8", "Data": text}},
        },
    )
