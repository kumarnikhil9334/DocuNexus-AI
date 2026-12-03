from datetime import datetime, timezone

from bson import ObjectId
from pymongo.errors import DuplicateKeyError
from fastapi import HTTPException

from app.database.mongodb import users_collection

from app.utils.security import (
    hash_password,
    verify_password,
    create_access_token
)


# Prevent timing differences during login
DUMMY_PASSWORD_HASH = hash_password(
    "dummy-password-for-timing-protection"
)


# Format user details
def format_user(user):
    return {
        "id": str(user["_id"]),
        "name": user["name"],
        "email": user["email"]
    }


# Register new user
def register_user(name: str, email: str, password: str):

    name = name.strip()
    email = email.strip().lower()

    if len(name) < 2:
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid name"
        )

    existing_user = users_collection.find_one({
        "email": email
    })

    if existing_user:
        raise HTTPException(
            status_code=409,
            detail="Email is already registered"
        )

    user = {
        "name": name,
        "email": email,
        "password_hash": hash_password(password),
        "is_active": True,
        "created_at": datetime.now(timezone.utc)
    }

    try:
        result = users_collection.insert_one(user)

    except DuplicateKeyError:
        raise HTTPException(
            status_code=409,
            detail="Email is already registered"
        )

    user["_id"] = result.inserted_id

    token = create_access_token(
        str(result.inserted_id)
    )

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": format_user(user)
    }


# Login existing user
def login_user(email: str, password: str):

    email = email.strip().lower()

    user = users_collection.find_one({
        "email": email
    })

    stored_hash = (
        user["password_hash"]
        if user
        else DUMMY_PASSWORD_HASH
    )

    password_valid = verify_password(
        password,
        stored_hash
    )

    if not user or not password_valid:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    if not user.get("is_active", False):
        raise HTTPException(
            status_code=403,
            detail="Account is inactive"
        )

    token = create_access_token(
        str(user["_id"])
    )

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": format_user(user)
    }


# Get user by MongoDB ID
def get_user_by_id(user_id: str):

    if not ObjectId.is_valid(user_id):
        return None

    return users_collection.find_one({
        "_id": ObjectId(user_id),
        "is_active": True
    })