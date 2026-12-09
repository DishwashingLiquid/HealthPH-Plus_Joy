import re
from datetime import datetime

from pydantic import BaseModel, Field, field_validator


MOBILE_ROLE_ID = "user"
MOBILE_ROLE_LABEL = "User"
MOBILE_REGISTRATION_SOURCE = "mobile_registration"
MOBILE_PASSWORD_MIN_LENGTH = 6
MOBILE_PASSWORD_MAX_LENGTH = 72


def normalize_mobile_email(value: str) -> str:
    normalized = str(value or "").strip().lower()
    if (
        not normalized
        or len(normalized) > 254
        or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", normalized)
    ):
        raise ValueError("A valid email address is required")
    return normalized


def validate_mobile_password(value: str) -> str:
    # Match Flutter registration; ASCII keeps the limit within bcrypt's 72 bytes.
    if not isinstance(value, str) or not MOBILE_PASSWORD_MIN_LENGTH <= len(value) <= MOBILE_PASSWORD_MAX_LENGTH:
        raise ValueError("Password must be between 6 and 72 characters")
    if not re.fullmatch(r"[A-Za-z0-9@!%()#]+", value):
        raise ValueError("Only letters, numbers, and these symbols are allowed: @ ! % ( ) #")
    if not re.search(r"[a-z]", value) or not re.search(r"[A-Z]", value):
        raise ValueError("Password must include upper- and lower-case letters")
    if not re.search(r"\d", value):
        raise ValueError("Password must include a number")
    if not re.search(r"[@!%()#]", value):
        raise ValueError("Password must include a symbol: @ ! % ( ) #")
    return value


class MobileRegistrationRequest(BaseModel):
    fullName: str
    email: str
    password: str = Field(min_length=MOBILE_PASSWORD_MIN_LENGTH, max_length=MOBILE_PASSWORD_MAX_LENGTH)
    roleId: str
    roleLabel: str
    regionCode: str
    regionLabel: str
    province: str
    city: str
    barangay: str
    source: str

    @field_validator("fullName", "regionLabel", "province", "city", "barangay")
    @classmethod
    def required_text(cls, value, info):
        normalized = str(value or "").strip()
        if not normalized:
            raise ValueError(f"{info.field_name} is required")
        if len(normalized) > 120:
            raise ValueError(f"{info.field_name} must be at most 120 characters")
        return normalized

    @field_validator("regionCode")
    @classmethod
    def region_code(cls, value):
        normalized = str(value or "").strip().upper()
        if not normalized or len(normalized) > 24:
            raise ValueError("regionCode is required and must be at most 24 characters")
        return normalized

    @field_validator("email")
    @classmethod
    def validate_email(cls, value):
        return normalize_mobile_email(value)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value):
        return validate_mobile_password(value)

    @field_validator("roleId")
    @classmethod
    def role_id(cls, value):
        if value != MOBILE_ROLE_ID:
            raise ValueError("roleId must be user")
        return MOBILE_ROLE_ID

    @field_validator("roleLabel")
    @classmethod
    def role_label(cls, value):
        if value != MOBILE_ROLE_LABEL:
            raise ValueError("roleLabel must be User")
        return MOBILE_ROLE_LABEL

    @field_validator("source")
    @classmethod
    def validate_source(cls, value):
        if value != MOBILE_REGISTRATION_SOURCE:
            raise ValueError("source must be mobile_registration")
        return MOBILE_REGISTRATION_SOURCE


class MobileLoginRequest(BaseModel):
    email: str
    password: str

    @field_validator("email")
    @classmethod
    def validate_email(cls, value):
        return normalize_mobile_email(value)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value):
        if not isinstance(value, str) or not value or len(value) > 128:
            raise ValueError("A password is required")
        return value


def validate_mobile_pin(value: str) -> str:
    """Validate an app PIN without ever treating it as an account password."""
    normalized = str(value or "").strip()
    if not re.fullmatch(r"\d{4,12}", normalized):
        raise ValueError("PIN must contain between 4 and 12 digits")
    return normalized


class MobileUserPinUpdate(BaseModel):
    pin: str

    @field_validator("pin")
    @classmethod
    def pin_value(cls, value):
        return validate_mobile_pin(value)


class MobileUserPinVerify(BaseModel):
    pin: str

    @field_validator("pin")
    @classmethod
    def pin_value(cls, value):
        return validate_mobile_pin(value)


class MobileUserDocument(BaseModel):
    id: str
    fullName: str
    email: str
    passwordHash: str
    roleId: str = MOBILE_ROLE_ID
    roleLabel: str = MOBILE_ROLE_LABEL
    regionCode: str
    regionLabel: str
    province: str
    city: str
    barangay: str
    source: str = MOBILE_REGISTRATION_SOURCE
    createdAt: datetime
    updatedAt: datetime
