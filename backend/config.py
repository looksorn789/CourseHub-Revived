import os
from datetime import timedelta
from dotenv import load_dotenv

load_dotenv()


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY")
    SUPABASE_JWT_SECRET = os.getenv("SUPABASE_JWT_SECRET")
    JWT_SECRET_KEY = SUPABASE_JWT_SECRET
    JWT_ALGORITHM = "HS256"
    # Supabase signs user tokens with its asymmetric key (ES256/RS256); projects
    # still on the legacy shared secret use HS256. app.setup_jwt picks the key.
    JWT_DECODE_ALGORITHMS = ["ES256", "RS256", "HS256"]
    JWT_TOKEN_LOCATION = ["headers"]
    JWT_HEADER_NAME = "Authorization"
    JWT_HEADER_TYPE = "Bearer"
    JWT_IDENTITY_CLAIM = "sub"
    JWT_DECODE_AUDIENCE = "authenticated"
    JWT_DECODE_ISSUER = os.getenv("SUPABASE_URL") + "/auth/v1"
    # Seconds our clock and Supabase's may differ. Without it, a slow clock
    # refuses brand new tokens as "not yet valid", right after signing in.
    JWT_DECODE_LEEWAY = 30
    JWT_ERROR_MESSAGE_KEY = "msg"
    JWT_COOKIE_CSRF_PROTECT = False
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=1)
    MONGO_URI = os.getenv("MONGO_URI")
    SUPABASE_URL = os.getenv("SUPABASE_URL")
    SUPABASE_KEY = os.getenv("SUPABASE_KEY")
    AWS_ACCESS_KEY_ID = os.getenv("AWS_ACCESS_KEY_ID")
    AWS_SECRET_ACCESS_KEY = os.getenv("AWS_SECRET_ACCESS_KEY")
    AWS_REGION_NAME = os.getenv("AWS_REGION")
    EMAIL_FROM = os.getenv("EMAIL_FROM")
    FRONTEND_URL = os.getenv("FRONTEND_URL")
    # CourseAi is switched off without a key.
    ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY")
    # Most CourseAi messages per day for the whole site, to cap the cost.
    AI_DAILY_LIMIT = int(os.getenv("AI_DAILY_LIMIT", "500"))
    # What one account may spend on CourseAi, in dollars.
    AI_CREDIT_PER_USER = float(os.getenv("AI_CREDIT_PER_USER", "1"))
    # Who gets the requests for more credits.
    AI_INQUIRY_EMAIL = os.getenv("AI_INQUIRY_EMAIL")
    # Who gets reported posts.
    REPORT_EMAIL = os.getenv("REPORT_EMAIL") or AI_INQUIRY_EMAIL
    # Largest request body Flask accepts (chat files are the biggest, up to 13 MB).
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024
    DEBUG = os.getenv("DEBUG", "False") == "True"
