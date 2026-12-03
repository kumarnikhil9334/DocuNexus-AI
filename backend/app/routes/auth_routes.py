from fastapi import (
    APIRouter,
    Depends,
    HTTPException
)

from fastapi.security import (
    HTTPBearer,
    HTTPAuthorizationCredentials
)

from app.schemas.auth_schema import (
    RegisterRequest,
    LoginRequest,
    TokenResponse,
    UserResponse
)

from app.services.auth_service import (
    register_user,
    login_user,
    get_user_by_id,
    format_user
)

from app.utils.security import decode_access_token


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)

security = HTTPBearer(auto_error=False)


# Get authenticated user
def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):

    unauthorized = HTTPException(
        status_code=401,
        detail="Invalid or expired authentication token",
        headers={"WWW-Authenticate": "Bearer"}
    )

    if credentials is None:
        raise unauthorized

    user_id = decode_access_token(
        credentials.credentials
    )

    if not user_id:
        raise unauthorized

    user = get_user_by_id(user_id)

    if not user:
        raise unauthorized

    return user


# Registration API
@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=201
)
def register(request: RegisterRequest):

    return register_user(
        name=request.name,
        email=request.email,
        password=request.password
    )


# Login API
@router.post(
    "/login",
    response_model=TokenResponse
)
def login(request: LoginRequest):

    return login_user(
        email=request.email,
        password=request.password
    )


# Current user profile API
@router.get(
    "/me",
    response_model=UserResponse
)
def current_user(
    user=Depends(get_current_user)
):

    return format_user(user)


# Logout API
@router.post("/logout")
def logout(
    user=Depends(get_current_user)
):

    return {
        "message": "Remove the access token from the client"
    }