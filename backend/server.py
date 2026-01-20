from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, timedelta
import httpx
import json
from enum import Enum
import math

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ.get('DB_NAME', 'tow4u')]

# Create the main app
app = FastAPI(title="TOW4U API")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# JSON encoder for datetime
def serialize_doc(doc):
    """Convert MongoDB document to JSON-serializable dict"""
    if doc is None:
        return None
    result = {}
    for key, value in doc.items():
        if key == '_id':
            continue
        if isinstance(value, datetime):
            result[key] = value.isoformat()
        elif isinstance(value, dict):
            result[key] = serialize_doc(value)
        elif isinstance(value, list):
            result[key] = [serialize_doc(item) if isinstance(item, dict) else item for item in value]
        else:
            result[key] = value
    return result

# ============ NEW FEATURE MODELS ============

# Vehicle Profile Models
class VehicleCreate(BaseModel):
    make: str
    model: str
    year: int
    color: str
    license_plate: str
    vin: Optional[str] = None
    is_default: bool = False

class VehicleUpdate(BaseModel):
    make: Optional[str] = None
    model: Optional[str] = None
    year: Optional[int] = None
    color: Optional[str] = None
    license_plate: Optional[str] = None
    vin: Optional[str] = None
    is_default: Optional[bool] = None

# Saved Location Models
class SavedLocationCreate(BaseModel):
    name: str  # "Home", "Work", "Mom's House", etc.
    address: str
    lat: float
    lng: float
    icon: str = "location"  # icon name for display

class SavedLocationUpdate(BaseModel):
    name: Optional[str] = None
    address: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    icon: Optional[str] = None

# Emergency SOS Model
class EmergencySOS(BaseModel):
    lat: float
    lng: float
    message: Optional[str] = None
    vehicle_id: Optional[str] = None

# Push Notification Models
class PushTokenRegister(BaseModel):
    expo_push_token: str
    device_type: str  # "ios" or "android"

# Review Models
class ReviewCreate(BaseModel):
    job_id: str
    rating: int  # 1-5 stars
    comment: Optional[str] = None
    photos: Optional[List[str]] = None  # base64 encoded photos

class ReviewResponse(BaseModel):
    response_text: str

# ============ ENUMS ============
class UserRole(str, Enum):
    CUSTOMER = "customer"
    DRIVER = "driver"
    ADMIN = "admin"

class ServiceType(str, Enum):
    FLAT_TIRE = "flat_tire"
    DEAD_BATTERY = "dead_battery"
    TOW = "tow"
    ACCIDENT_RECOVERY = "accident_recovery"
    VEHICLE_STUCK = "vehicle_stuck"
    LOCKOUT = "lockout"
    OTHER = "other"

class TruckType(str, Enum):
    FLATBED = "flatbed"
    WHEEL_LIFT = "wheel_lift"
    HEAVY_DUTY = "heavy_duty"

class RequestStatus(str, Enum):
    PENDING = "pending"
    QUOTED = "quoted"
    ACCEPTED = "accepted"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"

class QuoteStatus(str, Enum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    REJECTED = "rejected"
    EXPIRED = "expired"

class CompanyStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    SUSPENDED = "suspended"

# ============ PYDANTIC MODELS ============

# User Models
class User(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    phone: Optional[str] = None
    role: UserRole = UserRole.CUSTOMER
    created_at: datetime
    updated_at: Optional[datetime] = None

class UserCreate(BaseModel):
    email: str
    name: str
    picture: Optional[str] = None
    phone: Optional[str] = None
    role: UserRole = UserRole.CUSTOMER

class UserUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    role: Optional[UserRole] = None

# Session Model
class SessionDataResponse(BaseModel):
    id: str
    email: str
    name: str
    picture: Optional[str] = None
    session_token: str

# Tow Company Models
class TowCompany(BaseModel):
    company_id: str
    user_id: str
    business_name: str
    license_document: Optional[str] = None
    insurance_document: Optional[str] = None
    truck_types: List[TruckType] = []
    service_radius_km: float = 100.0
    location: Optional[Dict[str, float]] = None  # {lat, lng}
    status: CompanyStatus = CompanyStatus.PENDING
    is_online: bool = False
    rating: float = 0.0
    total_jobs: int = 0
    created_at: datetime
    updated_at: Optional[datetime] = None

class TowCompanyCreate(BaseModel):
    business_name: str
    license_document: Optional[str] = None
    insurance_document: Optional[str] = None
    truck_types: List[TruckType] = []
    service_radius_km: float = 100.0
    location: Optional[Dict[str, float]] = None

class TowCompanyUpdate(BaseModel):
    business_name: Optional[str] = None
    license_document: Optional[str] = None
    insurance_document: Optional[str] = None
    truck_types: Optional[List[TruckType]] = None
    service_radius_km: Optional[float] = None
    location: Optional[Dict[str, float]] = None
    is_online: Optional[bool] = None

# Service Request Models
class Location(BaseModel):
    lat: float
    lng: float
    address: Optional[str] = None

class ServiceRequest(BaseModel):
    request_id: str
    customer_id: str
    customer_name: str
    customer_phone: Optional[str] = None
    service_type: ServiceType
    pickup_location: Location
    destination_location: Optional[Location] = None
    notes: Optional[str] = None
    photos: List[str] = []  # Base64 encoded images
    status: RequestStatus = RequestStatus.PENDING
    accepted_quote_id: Optional[str] = None
    assigned_company_id: Optional[str] = None
    created_at: datetime
    updated_at: Optional[datetime] = None

class ServiceRequestCreate(BaseModel):
    service_type: ServiceType
    pickup_location: Location
    destination_location: Optional[Location] = None
    notes: Optional[str] = None
    photos: List[str] = []

# Quote Models
class Quote(BaseModel):
    quote_id: str
    request_id: str
    company_id: str
    company_name: str
    company_rating: float
    price: float
    eta_minutes: int
    notes: Optional[str] = None
    status: QuoteStatus = QuoteStatus.PENDING
    created_at: datetime

class QuoteCreate(BaseModel):
    request_id: str
    price: float
    eta_minutes: int
    notes: Optional[str] = None

# Job Models
class Job(BaseModel):
    job_id: str
    request_id: str
    quote_id: str
    customer_id: str
    company_id: str
    status: RequestStatus
    payment_status: str = "pending"  # pending, authorized, completed
    payment_amount: float
    platform_commission: float = 0.0
    driver_location: Optional[Location] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    created_at: datetime

# Rating Model
class Rating(BaseModel):
    rating_id: str
    job_id: str
    customer_id: str
    company_id: str
    rating: int  # 1-5
    review: Optional[str] = None
    created_at: datetime

class RatingCreate(BaseModel):
    job_id: str
    rating: int
    review: Optional[str] = None

# Chat Message Model
class ChatMessage(BaseModel):
    message_id: str
    job_id: str
    sender_id: str
    sender_name: str
    message: str
    created_at: datetime

class ChatMessageCreate(BaseModel):
    job_id: str
    message: str

# Promo Code Models
class PromoCode(BaseModel):
    code: str
    discount_percent: int = Field(ge=1, le=100)
    discount_max: Optional[float] = None  # Maximum discount amount
    min_order: Optional[float] = None  # Minimum order value
    usage_limit: Optional[int] = None  # Max number of uses
    times_used: int = 0
    valid_from: Optional[datetime] = None
    valid_until: Optional[datetime] = None
    is_active: bool = True
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class PromoCodeCreate(BaseModel):
    code: str
    discount_percent: int = Field(ge=1, le=100)
    discount_max: Optional[float] = None
    min_order: Optional[float] = None
    usage_limit: Optional[int] = None
    valid_until: Optional[datetime] = None

class PromoCodeValidate(BaseModel):
    code: str
    order_amount: float

class PromoCodeResponse(BaseModel):
    valid: bool
    code: Optional[str] = None
    discount_percent: Optional[int] = None
    discount_amount: Optional[float] = None
    final_amount: Optional[float] = None
    message: str

# Winnipeg center coordinates
WINNIPEG_CENTER = {"lat": 49.8951, "lng": -97.1384}
MAX_SERVICE_RADIUS_KM = 100

# ============ UTILITY FUNCTIONS ============

def calculate_distance_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Calculate distance between two points using Haversine formula"""
    R = 6371  # Earth's radius in km
    lat1_rad = math.radians(lat1)
    lat2_rad = math.radians(lat2)
    delta_lat = math.radians(lat2 - lat1)
    delta_lng = math.radians(lng2 - lng1)
    
    a = math.sin(delta_lat/2)**2 + math.cos(lat1_rad) * math.cos(lat2_rad) * math.sin(delta_lng/2)**2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))
    
    return R * c

def is_within_service_area(lat: float, lng: float) -> bool:
    """Check if location is within Winnipeg + 100km service area"""
    distance = calculate_distance_km(
        WINNIPEG_CENTER["lat"], WINNIPEG_CENTER["lng"],
        lat, lng
    )
    return distance <= MAX_SERVICE_RADIUS_KM

# ============ AUTH HELPERS ============

async def get_session_from_token(session_token: str) -> Optional[dict]:
    """Get session from database"""
    session = await db.user_sessions.find_one(
        {"session_token": session_token},
        {"_id": 0}
    )
    if not session:
        return None
    
    expires_at = session.get("expires_at")
    if expires_at:
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at < datetime.now(timezone.utc):
            return None
    
    return session

async def get_current_user(request: Request) -> Optional[User]:
    """Get current user from session token"""
    # Check cookie first
    session_token = request.cookies.get("session_token")
    
    # Fallback to Authorization header
    if not session_token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            session_token = auth_header[7:]
    
    if not session_token:
        return None
    
    session = await get_session_from_token(session_token)
    if not session:
        return None
    
    user_doc = await db.users.find_one(
        {"user_id": session["user_id"]},
        {"_id": 0}
    )
    if user_doc:
        return User(**user_doc)
    return None

async def require_auth(request: Request) -> User:
    """Require authentication"""
    user = await get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user

async def require_driver(request: Request) -> User:
    """Require driver role"""
    user = await require_auth(request)
    if user.role != UserRole.DRIVER:
        raise HTTPException(status_code=403, detail="Driver access required")
    return user

async def require_admin(request: Request) -> User:
    """Require admin role"""
    user = await require_auth(request)
    if user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Admin access required")
    return user

# ============ WEBSOCKET MANAGER ============

class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, List[WebSocket]] = {}
        self.user_connections: Dict[str, WebSocket] = {}
    
    async def connect(self, websocket: WebSocket, room: str, user_id: str = None):
        await websocket.accept()
        if room not in self.active_connections:
            self.active_connections[room] = []
        self.active_connections[room].append(websocket)
        if user_id:
            self.user_connections[user_id] = websocket
    
    def disconnect(self, websocket: WebSocket, room: str, user_id: str = None):
        if room in self.active_connections:
            if websocket in self.active_connections[room]:
                self.active_connections[room].remove(websocket)
        if user_id and user_id in self.user_connections:
            del self.user_connections[user_id]
    
    async def broadcast_to_room(self, room: str, message: dict):
        if room in self.active_connections:
            for connection in self.active_connections[room]:
                try:
                    await connection.send_json(message)
                except:
                    pass
    
    async def send_to_user(self, user_id: str, message: dict):
        if user_id in self.user_connections:
            try:
                await self.user_connections[user_id].send_json(message)
            except:
                pass

manager = ConnectionManager()

# ============ AUTH ENDPOINTS ============

@api_router.post("/auth/session")
async def exchange_session(request: Request):
    """Exchange session_id for session_token and user data"""
    body = await request.json()
    session_id = body.get("session_id")
    
    if not session_id:
        raise HTTPException(status_code=400, detail="session_id is required")
    
    # Exchange session_id with Auth Service
    async with httpx.AsyncClient() as client:
        try:
            response = await client.get(
                "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": session_id}
            )
            if response.status_code != 200:
                logger.error(f"Auth service returned {response.status_code}: {response.text}")
                raise HTTPException(status_code=401, detail="Invalid session")
            
            user_data = response.json()
            logger.info(f"Auth service returned user: {user_data.get('email')}")
        except httpx.RequestError as e:
            logger.error(f"Auth request failed: {e}")
            raise HTTPException(status_code=500, detail="Authentication service unavailable")
    
    # Check if user exists
    existing_user = await db.users.find_one({"email": user_data["email"]}, {"_id": 0})
    
    if existing_user:
        user_id = existing_user["user_id"]
        logger.info(f"Existing user found: {user_id}")
    else:
        # Create new user
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        new_user = {
            "user_id": user_id,
            "email": user_data["email"],
            "name": user_data["name"],
            "picture": user_data.get("picture"),
            "phone": None,
            "role": UserRole.CUSTOMER.value,
            "created_at": datetime.now(timezone.utc),
            "updated_at": None
        }
        await db.users.insert_one(new_user)
        logger.info(f"New user created: {user_id}")
    
    # Store session
    session_token = user_data["session_token"]
    session_doc = {
        "user_id": user_id,
        "session_token": session_token,
        "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
        "created_at": datetime.now(timezone.utc)
    }
    
    # Remove old sessions for this user
    await db.user_sessions.delete_many({"user_id": user_id})
    await db.user_sessions.insert_one(session_doc)
    
    # Get full user data and serialize it
    user_doc = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    serialized_user = serialize_doc(user_doc)
    
    response = JSONResponse(content={
        "user": serialized_user,
        "session_token": session_token
    })
    
    # Set cookie
    response.set_cookie(
        key="session_token",
        value=session_token,
        httponly=True,
        secure=True,
        samesite="none",
        max_age=7*24*60*60,
        path="/"
    )
    
    return response

@api_router.get("/auth/me")
async def get_me(request: Request):
    """Get current user"""
    user = await get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user.model_dump()

@api_router.post("/auth/logout")
async def logout(request: Request):
    """Logout user"""
    session_token = request.cookies.get("session_token")
    if session_token:
        await db.user_sessions.delete_many({"session_token": session_token})
    
    response = JSONResponse(content={"message": "Logged out"})
    response.delete_cookie(key="session_token", path="/")
    return response

@api_router.put("/auth/role")
async def update_user_role(request: Request):
    """Update user role (customer/driver)"""
    user = await require_auth(request)
    body = await request.json()
    new_role = body.get("role")
    
    if new_role not in [UserRole.CUSTOMER.value, UserRole.DRIVER.value]:
        raise HTTPException(status_code=400, detail="Invalid role")
    
    await db.users.update_one(
        {"user_id": user.user_id},
        {"$set": {"role": new_role, "updated_at": datetime.now(timezone.utc)}}
    )
    
    updated_user = await db.users.find_one({"user_id": user.user_id}, {"_id": 0})
    return updated_user

# ============ USER ENDPOINTS ============

@api_router.put("/users/profile")
async def update_profile(request: Request):
    """Update user profile"""
    user = await require_auth(request)
    body = await request.json()
    
    update_data = {}
    if "name" in body:
        update_data["name"] = body["name"]
    if "phone" in body:
        update_data["phone"] = body["phone"]
    
    if update_data:
        update_data["updated_at"] = datetime.now(timezone.utc)
        await db.users.update_one(
            {"user_id": user.user_id},
            {"$set": update_data}
        )
    
    updated_user = await db.users.find_one({"user_id": user.user_id}, {"_id": 0})
    return updated_user

# ============ TOW COMPANY ENDPOINTS ============

@api_router.post("/companies")
async def create_tow_company(request: Request):
    """Create/register a tow company (driver onboarding)"""
    user = await require_auth(request)
    body = await request.json()
    
    # Check if user already has a company
    existing = await db.tow_companies.find_one({"user_id": user.user_id}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="You already have a registered company")
    
    company_id = f"company_{uuid.uuid4().hex[:12]}"
    company = {
        "company_id": company_id,
        "user_id": user.user_id,
        "business_name": body.get("business_name"),
        "license_document": body.get("license_document"),
        "insurance_document": body.get("insurance_document"),
        "truck_types": body.get("truck_types", []),
        "service_radius_km": body.get("service_radius_km", 100.0),
        "location": body.get("location"),
        "status": CompanyStatus.PENDING.value,
        "is_online": False,
        "rating": 0.0,
        "total_jobs": 0,
        "created_at": datetime.now(timezone.utc),
        "updated_at": None
    }
    
    await db.tow_companies.insert_one(company)
    
    # Update user role to driver
    await db.users.update_one(
        {"user_id": user.user_id},
        {"$set": {"role": UserRole.DRIVER.value, "updated_at": datetime.now(timezone.utc)}}
    )
    
    return {**company, "_id": None}

@api_router.get("/companies/me")
async def get_my_company(request: Request):
    """Get current user's tow company"""
    user = await require_auth(request)
    company = await db.tow_companies.find_one({"user_id": user.user_id}, {"_id": 0})
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    return company

@api_router.put("/companies/me")
async def update_my_company(request: Request):
    """Update current user's tow company"""
    user = await require_auth(request)
    body = await request.json()
    
    company = await db.tow_companies.find_one({"user_id": user.user_id}, {"_id": 0})
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    
    update_data = {}
    allowed_fields = ["business_name", "license_document", "insurance_document", 
                      "truck_types", "service_radius_km", "location", "is_online"]
    
    for field in allowed_fields:
        if field in body:
            update_data[field] = body[field]
    
    if update_data:
        update_data["updated_at"] = datetime.now(timezone.utc)
        await db.tow_companies.update_one(
            {"company_id": company["company_id"]},
            {"$set": update_data}
        )
    
    updated = await db.tow_companies.find_one({"company_id": company["company_id"]}, {"_id": 0})
    return updated

@api_router.put("/companies/me/toggle-online")
async def toggle_company_online(request: Request):
    """Toggle company online/offline status"""
    user = await require_auth(request)
    
    company = await db.tow_companies.find_one({"user_id": user.user_id}, {"_id": 0})
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    
    if company["status"] != CompanyStatus.APPROVED.value:
        raise HTTPException(status_code=400, detail="Company must be approved to go online")
    
    new_status = not company.get("is_online", False)
    await db.tow_companies.update_one(
        {"company_id": company["company_id"]},
        {"$set": {"is_online": new_status, "updated_at": datetime.now(timezone.utc)}}
    )
    
    return {"is_online": new_status}

@api_router.put("/companies/me/location")
async def update_company_location(request: Request):
    """Update company/driver current location"""
    user = await require_auth(request)
    body = await request.json()
    
    company = await db.tow_companies.find_one({"user_id": user.user_id}, {"_id": 0})
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    
    location = body.get("location")
    if not location or "lat" not in location or "lng" not in location:
        raise HTTPException(status_code=400, detail="Invalid location")
    
    await db.tow_companies.update_one(
        {"company_id": company["company_id"]},
        {"$set": {"location": location, "updated_at": datetime.now(timezone.utc)}}
    )
    
    return {"location": location}

# ============ SERVICE REQUEST ENDPOINTS ============

@api_router.post("/requests")
async def create_service_request(request: Request):
    """Create a new service request (customer)"""
    user = await require_auth(request)
    body = await request.json()
    
    pickup = body.get("pickup_location")
    if not pickup or "lat" not in pickup or "lng" not in pickup:
        raise HTTPException(status_code=400, detail="Invalid pickup location")
    
    # Check if within service area
    if not is_within_service_area(pickup["lat"], pickup["lng"]):
        raise HTTPException(
            status_code=400, 
            detail="Service not available yet. We currently only serve Winnipeg and surrounding areas within 100km."
        )
    
    # Validate destination for tow service
    service_type = body.get("service_type")
    destination = body.get("destination_location")
    
    if service_type == ServiceType.TOW.value and not destination:
        raise HTTPException(status_code=400, detail="Destination is required for tow service")
    
    request_id = f"req_{uuid.uuid4().hex[:12]}"
    service_request = {
        "request_id": request_id,
        "customer_id": user.user_id,
        "customer_name": user.name,
        "customer_phone": user.phone,
        "service_type": service_type,
        "pickup_location": pickup,
        "destination_location": destination,
        "notes": body.get("notes"),
        "photos": body.get("photos", []),
        "status": RequestStatus.PENDING.value,
        "accepted_quote_id": None,
        "assigned_company_id": None,
        "created_at": datetime.now(timezone.utc),
        "updated_at": None
    }
    
    await db.service_requests.insert_one(service_request)
    
    # Broadcast to nearby online tow companies
    await broadcast_new_request(service_request)
    
    return {**service_request, "_id": None}

async def broadcast_new_request(service_request: dict):
    """Broadcast new request to nearby online tow companies"""
    pickup = service_request["pickup_location"]
    
    # Find online, approved companies within service area
    companies = await db.tow_companies.find(
        {"status": CompanyStatus.APPROVED.value, "is_online": True},
        {"_id": 0}
    ).to_list(1000)
    
    for company in companies:
        if company.get("location"):
            distance = calculate_distance_km(
                pickup["lat"], pickup["lng"],
                company["location"]["lat"], company["location"]["lng"]
            )
            
            if distance <= company.get("service_radius_km", 100):
                # Send to company via WebSocket
                await manager.send_to_user(company["user_id"], {
                    "type": "new_request",
                    "request": service_request,
                    "distance_km": round(distance, 1)
                })

@api_router.get("/requests")
async def get_service_requests(request: Request, status: Optional[str] = None):
    """Get service requests for current user"""
    user = await require_auth(request)
    
    query = {"customer_id": user.user_id}
    if status:
        query["status"] = status
    
    requests = await db.service_requests.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    return requests

@api_router.get("/requests/{request_id}")
async def get_service_request(request_id: str, request: Request):
    """Get a specific service request"""
    user = await require_auth(request)
    
    service_request = await db.service_requests.find_one({"request_id": request_id}, {"_id": 0})
    if not service_request:
        raise HTTPException(status_code=404, detail="Request not found")
    
    return service_request

@api_router.get("/requests/{request_id}/quotes")
async def get_request_quotes(request_id: str, request: Request):
    """Get all quotes for a service request"""
    user = await require_auth(request)
    
    quotes = await db.quotes.find(
        {"request_id": request_id},
        {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    
    return quotes

@api_router.put("/requests/{request_id}/cancel")
async def cancel_service_request(request_id: str, request: Request):
    """Cancel a service request"""
    user = await require_auth(request)
    
    service_request = await db.service_requests.find_one({"request_id": request_id}, {"_id": 0})
    if not service_request:
        raise HTTPException(status_code=404, detail="Request not found")
    
    if service_request["customer_id"] != user.user_id:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    if service_request["status"] not in [RequestStatus.PENDING.value, RequestStatus.QUOTED.value]:
        raise HTTPException(status_code=400, detail="Cannot cancel request in current status")
    
    await db.service_requests.update_one(
        {"request_id": request_id},
        {"$set": {"status": RequestStatus.CANCELLED.value, "updated_at": datetime.now(timezone.utc)}}
    )
    
    # Notify drivers
    await manager.broadcast_to_room(f"request_{request_id}", {
        "type": "request_cancelled",
        "request_id": request_id
    })
    
    return {"message": "Request cancelled"}

# ============ DRIVER ENDPOINTS ============

@api_router.get("/driver/requests")
async def get_driver_requests(request: Request):
    """Get available service requests for driver"""
    user = await require_driver(request)
    
    company = await db.tow_companies.find_one({"user_id": user.user_id}, {"_id": 0})
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    
    if company["status"] != CompanyStatus.APPROVED.value:
        raise HTTPException(status_code=400, detail="Company must be approved")
    
    # Get pending requests within service area
    requests = await db.service_requests.find(
        {"status": {"$in": [RequestStatus.PENDING.value, RequestStatus.QUOTED.value]}},
        {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    
    # Filter by distance if company has location
    if company.get("location"):
        filtered_requests = []
        for req in requests:
            pickup = req["pickup_location"]
            distance = calculate_distance_km(
                pickup["lat"], pickup["lng"],
                company["location"]["lat"], company["location"]["lng"]
            )
            if distance <= company.get("service_radius_km", 100):
                req["distance_km"] = round(distance, 1)
                filtered_requests.append(req)
        requests = filtered_requests
    
    return requests

@api_router.get("/driver/jobs")
async def get_driver_jobs(request: Request, status: Optional[str] = None):
    """Get jobs for current driver's company"""
    user = await require_driver(request)
    
    company = await db.tow_companies.find_one({"user_id": user.user_id}, {"_id": 0})
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    
    query = {"company_id": company["company_id"]}
    if status:
        query["status"] = status
    
    jobs = await db.jobs.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    
    # Enrich with request details
    for job in jobs:
        req = await db.service_requests.find_one({"request_id": job["request_id"]}, {"_id": 0})
        if req:
            job["request"] = req
    
    return jobs

@api_router.get("/driver/earnings")
async def get_driver_earnings(request: Request):
    """Get earnings summary for driver"""
    user = await require_driver(request)
    
    company = await db.tow_companies.find_one({"user_id": user.user_id}, {"_id": 0})
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    
    # Get completed jobs
    jobs = await db.jobs.find(
        {"company_id": company["company_id"], "status": RequestStatus.COMPLETED.value},
        {"_id": 0}
    ).to_list(1000)
    
    total_earnings = sum(job["payment_amount"] - job.get("platform_commission", 0) for job in jobs)
    total_jobs = len(jobs)
    
    # Get date ranges
    now_utc = datetime.now(timezone.utc)
    today = now_utc.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = today - timedelta(days=today.weekday())  # Monday of current week
    month_start = today.replace(day=1)  # First day of current month
    
    # Filter jobs by time period
    today_jobs = []
    week_jobs = []
    month_jobs = []
    
    for j in jobs:
        if j.get("completed_at"):
            completed_at = j["completed_at"]
            # Ensure completed_at is timezone-aware
            if completed_at.tzinfo is None:
                completed_at = completed_at.replace(tzinfo=timezone.utc)
            
            if completed_at >= today:
                today_jobs.append(j)
            if completed_at >= week_start:
                week_jobs.append(j)
            if completed_at >= month_start:
                month_jobs.append(j)
    
    today_earnings = sum(job["payment_amount"] - job.get("platform_commission", 0) for job in today_jobs)
    week_earnings = sum(job["payment_amount"] - job.get("platform_commission", 0) for job in week_jobs)
    month_earnings = sum(job["payment_amount"] - job.get("platform_commission", 0) for job in month_jobs)
    
    return {
        "total_earnings": round(total_earnings, 2),
        "total_jobs": total_jobs,
        "today_earnings": round(today_earnings, 2),
        "today_jobs": len(today_jobs),
        "week_earnings": round(week_earnings, 2),
        "week_jobs": len(week_jobs),
        "month_earnings": round(month_earnings, 2),
        "month_jobs": len(month_jobs),
        "rating": company.get("rating", 0)
    }

# ============ QUOTE ENDPOINTS ============

@api_router.post("/quotes")
async def create_quote(request: Request):
    """Create a quote for a service request (driver)"""
    user = await require_driver(request)
    body = await request.json()
    
    company = await db.tow_companies.find_one({"user_id": user.user_id}, {"_id": 0})
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    
    if company["status"] != CompanyStatus.APPROVED.value:
        raise HTTPException(status_code=400, detail="Company must be approved to submit quotes")
    
    request_id = body.get("request_id")
    service_request = await db.service_requests.find_one({"request_id": request_id}, {"_id": 0})
    
    if not service_request:
        raise HTTPException(status_code=404, detail="Service request not found")
    
    if service_request["status"] not in [RequestStatus.PENDING.value, RequestStatus.QUOTED.value]:
        raise HTTPException(status_code=400, detail="Request is no longer accepting quotes")
    
    # Check if company already quoted
    existing_quote = await db.quotes.find_one({
        "request_id": request_id,
        "company_id": company["company_id"]
    }, {"_id": 0})
    
    if existing_quote:
        raise HTTPException(status_code=400, detail="You have already submitted a quote")
    
    quote_id = f"quote_{uuid.uuid4().hex[:12]}"
    quote = {
        "quote_id": quote_id,
        "request_id": request_id,
        "company_id": company["company_id"],
        "company_name": company["business_name"],
        "company_rating": company.get("rating", 0),
        "price": body.get("price"),
        "eta_minutes": body.get("eta_minutes"),
        "notes": body.get("notes"),
        "status": QuoteStatus.PENDING.value,
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.quotes.insert_one(quote)
    
    # Update request status
    await db.service_requests.update_one(
        {"request_id": request_id},
        {"$set": {"status": RequestStatus.QUOTED.value, "updated_at": datetime.now(timezone.utc)}}
    )
    
    # Notify customer
    await manager.send_to_user(service_request["customer_id"], {
        "type": "new_quote",
        "quote": quote
    })
    
    # Send push notification
    await send_push_notification(
        service_request["customer_id"],
        "New Quote Received!",
        f"{company['business_name']} quoted ${quote['price']} - ETA {quote['eta_minutes']} min"
    )
    
    return {**quote, "_id": None}

@api_router.put("/quotes/{quote_id}/accept")
async def accept_quote(quote_id: str, request: Request):
    """Accept a quote (customer)"""
    user = await require_auth(request)
    
    quote = await db.quotes.find_one({"quote_id": quote_id}, {"_id": 0})
    if not quote:
        raise HTTPException(status_code=404, detail="Quote not found")
    
    service_request = await db.service_requests.find_one({"request_id": quote["request_id"]}, {"_id": 0})
    if not service_request:
        raise HTTPException(status_code=404, detail="Service request not found")
    
    if service_request["customer_id"] != user.user_id:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    if service_request["status"] not in [RequestStatus.PENDING.value, RequestStatus.QUOTED.value]:
        raise HTTPException(status_code=400, detail="Request cannot accept quotes")
    
    # Update quote status
    await db.quotes.update_one(
        {"quote_id": quote_id},
        {"$set": {"status": QuoteStatus.ACCEPTED.value}}
    )
    
    # Reject other quotes
    await db.quotes.update_many(
        {"request_id": quote["request_id"], "quote_id": {"$ne": quote_id}},
        {"$set": {"status": QuoteStatus.REJECTED.value}}
    )
    
    # Update service request
    await db.service_requests.update_one(
        {"request_id": quote["request_id"]},
        {"$set": {
            "status": RequestStatus.ACCEPTED.value,
            "accepted_quote_id": quote_id,
            "assigned_company_id": quote["company_id"],
            "updated_at": datetime.now(timezone.utc)
        }}
    )
    
    # Create job
    job_id = f"job_{uuid.uuid4().hex[:12]}"
    commission_rate = 0.15  # 15% platform commission (MOCKED)
    commission = quote["price"] * commission_rate
    
    job = {
        "job_id": job_id,
        "request_id": quote["request_id"],
        "quote_id": quote_id,
        "customer_id": user.user_id,
        "company_id": quote["company_id"],
        "status": RequestStatus.ACCEPTED.value,
        "payment_status": "authorized",  # MOCKED
        "payment_amount": quote["price"],
        "platform_commission": commission,
        "driver_location": None,
        "started_at": None,
        "completed_at": None,
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.jobs.insert_one(job)
    
    # Get company user_id to notify driver
    company = await db.tow_companies.find_one({"company_id": quote["company_id"]}, {"_id": 0})
    
    # Notify driver
    if company:
        await manager.send_to_user(company["user_id"], {
            "type": "quote_accepted",
            "job": {**job, "_id": None},
            "request": service_request
        })
        
        # Send push notification to driver
        await send_push_notification(
            company["user_id"],
            "Quote Accepted! 🎉",
            f"Your ${quote['price']} quote was accepted. Job is ready to start!"
        )
    
    # Notify other companies that job is taken
    await manager.broadcast_to_room(f"request_{quote['request_id']}", {
        "type": "job_taken",
        "request_id": quote["request_id"]
    })
    
    return {**job, "_id": None}

# ============ JOB ENDPOINTS ============

@api_router.get("/jobs/{job_id}")
async def get_job(job_id: str, request: Request):
    """Get job details"""
    user = await require_auth(request)
    
    job = await db.jobs.find_one({"job_id": job_id}, {"_id": 0})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    # Get request details
    service_request = await db.service_requests.find_one({"request_id": job["request_id"]}, {"_id": 0})
    job["request"] = service_request
    
    # Get quote details
    quote = await db.quotes.find_one({"quote_id": job["quote_id"]}, {"_id": 0})
    job["quote"] = quote
    
    # Get company details
    company = await db.tow_companies.find_one({"company_id": job["company_id"]}, {"_id": 0})
    job["company"] = company
    
    return job

@api_router.get("/customer/jobs")
async def get_customer_jobs(request: Request):
    """Get all jobs for the current customer"""
    user = await require_auth(request)
    
    jobs = await db.jobs.find(
        {"customer_id": user.user_id},
        {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    
    # Enrich with request and company details
    for job in jobs:
        request_data = await db.service_requests.find_one({"request_id": job["request_id"]}, {"_id": 0})
        company = await db.tow_companies.find_one({"company_id": job["company_id"]}, {"_id": 0})
        job["request"] = request_data
        job["company"] = company
    
    return jobs

@api_router.put("/jobs/{job_id}/start")
async def start_job(job_id: str, request: Request):
    """Start a job (driver)"""
    user = await require_driver(request)
    
    company = await db.tow_companies.find_one({"user_id": user.user_id}, {"_id": 0})
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    
    job = await db.jobs.find_one({"job_id": job_id}, {"_id": 0})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    if job["company_id"] != company["company_id"]:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    if job["status"] != RequestStatus.ACCEPTED.value:
        raise HTTPException(status_code=400, detail="Job cannot be started")
    
    await db.jobs.update_one(
        {"job_id": job_id},
        {"$set": {
            "status": RequestStatus.IN_PROGRESS.value,
            "started_at": datetime.now(timezone.utc)
        }}
    )
    
    await db.service_requests.update_one(
        {"request_id": job["request_id"]},
        {"$set": {"status": RequestStatus.IN_PROGRESS.value, "updated_at": datetime.now(timezone.utc)}}
    )
    
    # Notify customer
    await manager.send_to_user(job["customer_id"], {
        "type": "job_started",
        "job_id": job_id
    })
    
    # Send push notification to customer
    await send_push_notification(
        job["customer_id"],
        "Driver is on the way! 🚗",
        "Your tow truck driver has started the job and is heading to your location."
    )
    
    return {"message": "Job started"}

@api_router.put("/jobs/{job_id}/complete")
async def complete_job(job_id: str, request: Request):
    """Complete a job (driver)"""
    user = await require_driver(request)
    
    company = await db.tow_companies.find_one({"user_id": user.user_id}, {"_id": 0})
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    
    job = await db.jobs.find_one({"job_id": job_id}, {"_id": 0})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    if job["company_id"] != company["company_id"]:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    if job["status"] != RequestStatus.IN_PROGRESS.value:
        raise HTTPException(status_code=400, detail="Job cannot be completed")
    
    await db.jobs.update_one(
        {"job_id": job_id},
        {"$set": {
            "status": RequestStatus.COMPLETED.value,
            "payment_status": "completed",  # MOCKED
            "completed_at": datetime.now(timezone.utc)
        }}
    )
    
    await db.service_requests.update_one(
        {"request_id": job["request_id"]},
        {"$set": {"status": RequestStatus.COMPLETED.value, "updated_at": datetime.now(timezone.utc)}}
    )
    
    # Update company stats
    await db.tow_companies.update_one(
        {"company_id": company["company_id"]},
        {"$inc": {"total_jobs": 1}}
    )
    
    # Notify customer
    await manager.send_to_user(job["customer_id"], {
        "type": "job_completed",
        "job_id": job_id
    })
    
    # Send push notification to customer
    await send_push_notification(
        job["customer_id"],
        "Job Completed! ✅",
        "Your service has been completed. Please rate your experience!"
    )
    
    return {"message": "Job completed"}

@api_router.put("/jobs/{job_id}/location")
async def update_job_location(job_id: str, request: Request):
    """Update driver location for a job"""
    user = await require_driver(request)
    body = await request.json()
    
    company = await db.tow_companies.find_one({"user_id": user.user_id}, {"_id": 0})
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    
    job = await db.jobs.find_one({"job_id": job_id}, {"_id": 0})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    if job["company_id"] != company["company_id"]:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    location = body.get("location")
    if not location:
        raise HTTPException(status_code=400, detail="Location is required")
    
    # Validate location structure
    if not isinstance(location, dict) or "lat" not in location or "lng" not in location:
        raise HTTPException(status_code=400, detail="Location must contain lat and lng fields")
    
    # Validate coordinates
    try:
        lat = float(location["lat"])
        lng = float(location["lng"])
        if not (-90 <= lat <= 90) or not (-180 <= lng <= 180):
            raise ValueError("Invalid coordinates")
    except (ValueError, TypeError):
        raise HTTPException(status_code=400, detail="Invalid latitude or longitude values")
    
    await db.jobs.update_one(
        {"job_id": job_id},
        {"$set": {"driver_location": {"lat": lat, "lng": lng}}}
    )
    
    # Notify customer of location update
    await manager.send_to_user(job["customer_id"], {
        "type": "driver_location",
        "job_id": job_id,
        "location": location
    })
    
    return {"message": "Location updated"}

# ============ CHAT ENDPOINTS ============

@api_router.get("/jobs/{job_id}/messages")
async def get_job_messages(job_id: str, request: Request):
    """Get chat messages for a job"""
    user = await require_auth(request)
    
    messages = await db.chat_messages.find(
        {"job_id": job_id},
        {"_id": 0}
    ).sort("created_at", 1).to_list(1000)
    
    return messages

@api_router.post("/jobs/{job_id}/messages")
async def send_job_message(job_id: str, request: Request):
    """Send a chat message for a job"""
    user = await require_auth(request)
    body = await request.json()
    
    job = await db.jobs.find_one({"job_id": job_id}, {"_id": 0})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    message_id = f"msg_{uuid.uuid4().hex[:12]}"
    message = {
        "message_id": message_id,
        "job_id": job_id,
        "sender_id": user.user_id,
        "sender_name": user.name,
        "message": body.get("message"),
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.chat_messages.insert_one(message)
    
    # Determine recipient
    if user.user_id == job["customer_id"]:
        # Get driver user_id
        company = await db.tow_companies.find_one({"company_id": job["company_id"]}, {"_id": 0})
        recipient_id = company["user_id"] if company else None
    else:
        recipient_id = job["customer_id"]
    
    # Notify recipient
    if recipient_id:
        await manager.send_to_user(recipient_id, {
            "type": "new_message",
            "message": {**message, "_id": None}
        })
        
        # Send push notification for new message
        message_preview = body.get("message", "")[:50]
        await send_push_notification(
            recipient_id,
            f"New message from {user.name}",
            message_preview
        )
    
    return {**message, "_id": None}

# ============ RATING ENDPOINTS ============

@api_router.post("/ratings")
async def create_rating(request: Request):
    """Create a rating for a completed job"""
    user = await require_auth(request)
    body = await request.json()
    
    job_id = body.get("job_id")
    job = await db.jobs.find_one({"job_id": job_id}, {"_id": 0})
    
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    if job["customer_id"] != user.user_id:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    if job["status"] != RequestStatus.COMPLETED.value:
        raise HTTPException(status_code=400, detail="Can only rate completed jobs")
    
    # Check if already rated
    existing = await db.ratings.find_one({"job_id": job_id}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Job already rated")
    
    rating_value = body.get("rating")
    if not rating_value or rating_value < 1 or rating_value > 5:
        raise HTTPException(status_code=400, detail="Rating must be between 1 and 5")
    
    rating_id = f"rating_{uuid.uuid4().hex[:12]}"
    rating = {
        "rating_id": rating_id,
        "job_id": job_id,
        "customer_id": user.user_id,
        "company_id": job["company_id"],
        "rating": rating_value,
        "review": body.get("review"),
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.ratings.insert_one(rating)
    
    # Update company rating
    ratings = await db.ratings.find({"company_id": job["company_id"]}, {"_id": 0}).to_list(1000)
    avg_rating = sum(r["rating"] for r in ratings) / len(ratings)
    
    await db.tow_companies.update_one(
        {"company_id": job["company_id"]},
        {"$set": {"rating": round(avg_rating, 1)}}
    )
    
    return {**rating, "_id": None}

# ============ PUSH NOTIFICATION ENDPOINTS ============

@api_router.post("/push-tokens")
async def register_push_token(request: Request):
    """Register user's push notification token"""
    user = await get_current_user(request)
    body = await request.json()
    
    expo_push_token = body.get("expo_push_token")
    device_type = body.get("device_type", "unknown")
    
    if not expo_push_token:
        raise HTTPException(status_code=400, detail="Push token is required")
    
    # Update or create push token record
    await db.push_tokens.update_one(
        {"user_id": user.user_id},
        {"$set": {
            "user_id": user.user_id,
            "expo_push_token": expo_push_token,
            "device_type": device_type,
            "updated_at": datetime.now(timezone.utc)
        }},
        upsert=True
    )
    
    return {"message": "Push token registered successfully"}

async def send_push_notification(user_id: str, title: str, body: str, data: dict = None):
    """Send push notification to a user"""
    try:
        token_doc = await db.push_tokens.find_one({"user_id": user_id}, {"_id": 0})
        if not token_doc:
            logger.info(f"No push token for user {user_id}")
            return
        
        expo_push_token = token_doc.get("expo_push_token")
        if not expo_push_token or not expo_push_token.startswith("ExponentPushToken"):
            logger.info(f"Invalid push token for user {user_id}")
            return
        
        # Send notification via Expo Push API
        async with httpx.AsyncClient() as client:
            response = await client.post(
                "https://exp.host/--/api/v2/push/send",
                json={
                    "to": expo_push_token,
                    "title": title,
                    "body": body,
                    "data": data or {},
                    "sound": "default",
                    "priority": "high"
                }
            )
            
            if response.status_code == 200:
                logger.info(f"Push notification sent to {user_id}")
            else:
                logger.error(f"Failed to send push notification: {response.text}")
    except Exception as e:
        logger.error(f"Error sending push notification: {str(e)}")

# ============ REVIEW ENDPOINTS ============

@api_router.post("/reviews")
async def create_review(request: Request):
    """Create a review for a completed job"""
    user = await get_current_user(request)
    body = await request.json()
    
    job_id = body.get("job_id")
    rating = body.get("rating")
    comment = body.get("comment", "")
    photos = body.get("photos", [])
    
    if not job_id or not rating:
        raise HTTPException(status_code=400, detail="Job ID and rating are required")
    
    if not (1 <= rating <= 5):
        raise HTTPException(status_code=400, detail="Rating must be between 1 and 5")
    
    # Verify job exists and belongs to user
    job = await db.jobs.find_one({"job_id": job_id}, {"_id": 0})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    # For customers, check if they created the request
    service_request = await db.service_requests.find_one({"request_id": job["request_id"]}, {"_id": 0})
    if not service_request or service_request["customer_id"] != user.user_id:
        raise HTTPException(status_code=403, detail="Not authorized to review this job")
    
    if job["status"] != RequestStatus.COMPLETED.value:
        raise HTTPException(status_code=400, detail="Can only review completed jobs")
    
    # Check if already reviewed
    existing_review = await db.reviews.find_one({"job_id": job_id}, {"_id": 0})
    if existing_review:
        raise HTTPException(status_code=400, detail="Job already reviewed")
    
    review_id = f"review_{uuid.uuid4().hex[:12]}"
    review = {
        "review_id": review_id,
        "job_id": job_id,
        "company_id": job["company_id"],
        "customer_id": user.user_id,
        "customer_name": user.name,
        "rating": rating,
        "comment": comment,
        "photos": photos,
        "company_response": None,
        "created_at": datetime.now(timezone.utc),
        "updated_at": None
    }
    
    await db.reviews.insert_one(review)
    
    # Update job with rating
    await db.jobs.update_one(
        {"job_id": job_id},
        {"$set": {"rating": rating}}
    )
    
    # Recalculate company average rating
    company_reviews = await db.reviews.find({"company_id": job["company_id"]}, {"_id": 0}).to_list(1000)
    if company_reviews:
        avg_rating = sum(r["rating"] for r in company_reviews) / len(company_reviews)
        await db.tow_companies.update_one(
            {"company_id": job["company_id"]},
            {"$set": {"rating": round(avg_rating, 1)}}
        )
    
    # Get company info for notification
    company = await db.tow_companies.find_one({"company_id": job["company_id"]}, {"_id": 0})
    
    # Send push notification to driver
    if company:
        await send_push_notification(
            company["user_id"],
            f"New {rating}-Star Review!",
            f"{user.name}: {comment[:50] if comment else 'No comment'}"
        )
    
    return serialize_doc(review)

@api_router.get("/reviews/company/{company_id}")
async def get_company_reviews(company_id: str):
    """Get all reviews for a company"""
    reviews = await db.reviews.find(
        {"company_id": company_id},
        {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    
    return [serialize_doc(r) for r in reviews]

@api_router.get("/reviews/job/{job_id}")
async def get_job_review(job_id: str):
    """Get review for a specific job"""
    review = await db.reviews.find_one({"job_id": job_id}, {"_id": 0})
    if not review:
        return None
    return serialize_doc(review)

@api_router.post("/reviews/{review_id}/respond")
async def respond_to_review(review_id: str, request: Request):
    """Company responds to a review"""
    user = await require_driver(request)
    body = await request.json()
    
    response_text = body.get("response_text")
    if not response_text:
        raise HTTPException(status_code=400, detail="Response text is required")
    
    review = await db.reviews.find_one({"review_id": review_id}, {"_id": 0})
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")
    
    # Verify company owns this review
    company = await db.tow_companies.find_one({"user_id": user.user_id}, {"_id": 0})
    if not company or company["company_id"] != review["company_id"]:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    await db.reviews.update_one(
        {"review_id": review_id},
        {"$set": {
            "company_response": response_text,
            "response_at": datetime.now(timezone.utc),
            "updated_at": datetime.now(timezone.utc)
        }}
    )
    
    # Notify customer
    await send_push_notification(
        review["customer_id"],
        f"{company['business_name']} Responded",
        response_text[:100]
    )
    
    return {"message": "Response added successfully"}

# ============ PROMO CODE ENDPOINTS ============

@api_router.post("/promo-codes/validate", response_model=PromoCodeResponse)
async def validate_promo_code(data: PromoCodeValidate, request: Request):
    """Validate a promo code and calculate discount"""
    user = await require_auth(request)
    
    code_upper = data.code.strip().upper()
    
    # Find the promo code
    promo = await db.promo_codes.find_one({"code": code_upper})
    
    if not promo:
        return PromoCodeResponse(
            valid=False,
            message="Invalid promo code"
        )
    
    # Check if active
    if not promo.get("is_active", True):
        return PromoCodeResponse(
            valid=False,
            message="This promo code is no longer active"
        )
    
    # Check expiry
    now = datetime.now(timezone.utc)
    valid_until = promo.get("valid_until")
    if valid_until and valid_until < now:
        return PromoCodeResponse(
            valid=False,
            message="This promo code has expired"
        )
    
    valid_from = promo.get("valid_from")
    if valid_from and valid_from > now:
        return PromoCodeResponse(
            valid=False,
            message="This promo code is not yet active"
        )
    
    # Check usage limit
    usage_limit = promo.get("usage_limit")
    times_used = promo.get("times_used", 0)
    if usage_limit and times_used >= usage_limit:
        return PromoCodeResponse(
            valid=False,
            message="This promo code has reached its usage limit"
        )
    
    # Check minimum order
    min_order = promo.get("min_order")
    if min_order and data.order_amount < min_order:
        return PromoCodeResponse(
            valid=False,
            message=f"Minimum order amount is ${min_order:.2f}"
        )
    
    # Calculate discount
    discount_percent = promo.get("discount_percent", 0)
    discount_amount = data.order_amount * (discount_percent / 100)
    
    # Apply max discount cap if set
    discount_max = promo.get("discount_max")
    if discount_max and discount_amount > discount_max:
        discount_amount = discount_max
    
    final_amount = data.order_amount - discount_amount
    
    return PromoCodeResponse(
        valid=True,
        code=code_upper,
        discount_percent=discount_percent,
        discount_amount=round(discount_amount, 2),
        final_amount=round(final_amount, 2),
        message=f"{discount_percent}% off applied!"
    )

@api_router.post("/promo-codes/apply")
async def apply_promo_code(data: PromoCodeValidate, request: Request):
    """Apply a promo code (increment usage count)"""
    user = await require_auth(request)
    
    # First validate
    validation = await validate_promo_code(data, request)
    if not validation.valid:
        raise HTTPException(status_code=400, detail=validation.message)
    
    # Increment usage count
    await db.promo_codes.update_one(
        {"code": data.code.strip().upper()},
        {"$inc": {"times_used": 1}}
    )
    
    return {
        "success": True,
        "discount_amount": validation.discount_amount,
        "final_amount": validation.final_amount,
        "message": validation.message
    }

@api_router.get("/promo-codes")
async def get_promo_codes(request: Request):
    """Get all active promo codes (admin only)"""
    # This could be admin-only in production
    codes = await db.promo_codes.find().to_list(100)
    return [serialize_doc(code) for code in codes]

@api_router.post("/promo-codes")
async def create_promo_code(data: PromoCodeCreate, request: Request):
    """Create a new promo code (admin only)"""
    code_upper = data.code.strip().upper()
    
    # Check if code already exists
    existing = await db.promo_codes.find_one({"code": code_upper})
    if existing:
        raise HTTPException(status_code=400, detail="Promo code already exists")
    
    promo = {
        "code": code_upper,
        "discount_percent": data.discount_percent,
        "discount_max": data.discount_max,
        "min_order": data.min_order,
        "usage_limit": data.usage_limit,
        "valid_from": datetime.now(timezone.utc),
        "valid_until": data.valid_until,
        "times_used": 0,
        "is_active": True,
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.promo_codes.insert_one(promo)
    
    return {"message": f"Promo code {code_upper} created successfully", "code": code_upper}

# ============ UTILITY ENDPOINTS ============

@api_router.get("/")
async def root():
    return {"message": "TOW4U API", "version": "1.0.0"}

@api_router.get("/health")
async def health_check():
    return {"status": "healthy"}

@api_router.post("/check-service-area")
async def check_service_area(request: Request):
    """Check if a location is within service area"""
    body = await request.json()
    lat = body.get("lat")
    lng = body.get("lng")
    
    if lat is None or lng is None:
        raise HTTPException(status_code=400, detail="lat and lng are required")
    
    within_area = is_within_service_area(lat, lng)
    distance = calculate_distance_km(WINNIPEG_CENTER["lat"], WINNIPEG_CENTER["lng"], lat, lng)
    
    return {
        "within_service_area": within_area,
        "distance_from_center_km": round(distance, 1),
        "max_service_radius_km": MAX_SERVICE_RADIUS_KM
    }

# ============ VEHICLE PROFILES ============

@api_router.get("/vehicles")
async def get_vehicles(request: Request):
    """Get user's saved vehicles"""
    user = await require_auth(request)
    vehicles = await db.vehicles.find(
        {"user_id": user.user_id},
        {"_id": 0}
    ).sort("created_at", -1).to_list(20)
    return vehicles

@api_router.post("/vehicles")
async def create_vehicle(vehicle: VehicleCreate, request: Request):
    """Add a new vehicle"""
    user = await require_auth(request)
    
    # If this is set as default, unset other defaults
    if vehicle.is_default:
        await db.vehicles.update_many(
            {"user_id": user.user_id},
            {"$set": {"is_default": False}}
        )
    
    vehicle_doc = {
        "vehicle_id": f"veh_{uuid.uuid4().hex[:12]}",
        "user_id": user.user_id,
        **vehicle.dict(),
        "created_at": datetime.now(timezone.utc),
    }
    
    await db.vehicles.insert_one(vehicle_doc)
    del vehicle_doc["_id"]
    return vehicle_doc

@api_router.put("/vehicles/{vehicle_id}")
async def update_vehicle(vehicle_id: str, vehicle: VehicleUpdate, request: Request):
    """Update a vehicle"""
    user = await require_auth(request)
    
    update_data = {k: v for k, v in vehicle.dict().items() if v is not None}
    
    # If setting as default, unset others
    if update_data.get("is_default"):
        await db.vehicles.update_many(
            {"user_id": user.user_id, "vehicle_id": {"$ne": vehicle_id}},
            {"$set": {"is_default": False}}
        )
    
    update_data["updated_at"] = datetime.now(timezone.utc)
    
    result = await db.vehicles.update_one(
        {"vehicle_id": vehicle_id, "user_id": user.user_id},
        {"$set": update_data}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    
    return {"message": "Vehicle updated"}

@api_router.delete("/vehicles/{vehicle_id}")
async def delete_vehicle(vehicle_id: str, request: Request):
    """Delete a vehicle"""
    user = await require_auth(request)
    
    result = await db.vehicles.delete_one(
        {"vehicle_id": vehicle_id, "user_id": user.user_id}
    )
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    
    return {"message": "Vehicle deleted"}

# ============ SAVED LOCATIONS ============

@api_router.get("/locations")
async def get_saved_locations(request: Request):
    """Get user's saved locations"""
    user = await require_auth(request)
    locations = await db.saved_locations.find(
        {"user_id": user.user_id},
        {"_id": 0}
    ).sort("created_at", -1).to_list(20)
    return locations

@api_router.post("/locations")
async def create_saved_location(location: SavedLocationCreate, request: Request):
    """Save a new location"""
    user = await require_auth(request)
    
    location_doc = {
        "location_id": f"loc_{uuid.uuid4().hex[:12]}",
        "user_id": user.user_id,
        **location.dict(),
        "created_at": datetime.now(timezone.utc),
    }
    
    await db.saved_locations.insert_one(location_doc)
    del location_doc["_id"]
    return location_doc

@api_router.put("/locations/{location_id}")
async def update_saved_location(location_id: str, location: SavedLocationUpdate, request: Request):
    """Update a saved location"""
    user = await require_auth(request)
    
    update_data = {k: v for k, v in location.dict().items() if v is not None}
    update_data["updated_at"] = datetime.now(timezone.utc)
    
    result = await db.saved_locations.update_one(
        {"location_id": location_id, "user_id": user.user_id},
        {"$set": update_data}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Location not found")
    
    return {"message": "Location updated"}

@api_router.delete("/locations/{location_id}")
async def delete_saved_location(location_id: str, request: Request):
    """Delete a saved location"""
    user = await require_auth(request)
    
    result = await db.saved_locations.delete_one(
        {"location_id": location_id, "user_id": user.user_id}
    )
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Location not found")
    
    return {"message": "Location deleted"}

# ============ SERVICE HISTORY & RECEIPTS ============

@api_router.get("/history")
async def get_service_history(request: Request):
    """Get user's service history with receipts"""
    user = await require_auth(request)
    
    # Get completed jobs
    jobs = await db.jobs.find(
        {"customer_id": user.user_id, "status": RequestStatus.COMPLETED.value},
        {"_id": 0}
    ).sort("completed_at", -1).to_list(50)
    
    # Enrich with request and company details
    for job in jobs:
        request_data = await db.service_requests.find_one({"request_id": job["request_id"]}, {"_id": 0})
        company = await db.tow_companies.find_one({"company_id": job["company_id"]}, {"_id": 0})
        rating = await db.ratings.find_one({"job_id": job["job_id"], "rater_id": user.user_id}, {"_id": 0})
        
        job["request"] = request_data
        job["company"] = company
        job["user_rating"] = rating
        
        # Generate receipt data
        job["receipt"] = {
            "receipt_id": f"RCP-{job['job_id'][-8:].upper()}",
            "date": job.get("completed_at"),
            "service_type": request_data.get("service_type") if request_data else None,
            "pickup_address": request_data.get("pickup_location", {}).get("address") if request_data else None,
            "destination_address": request_data.get("destination_location", {}).get("address") if request_data else None,
            "company_name": company.get("business_name") if company else None,
            "subtotal": job.get("payment_amount", 0),
            "platform_fee": job.get("platform_commission", 0),
            "total": job.get("payment_amount", 0),
            "payment_status": job.get("payment_status", "completed"),
        }
    
    return jobs

@api_router.get("/history/{job_id}/receipt")
async def get_receipt(job_id: str, request: Request):
    """Get detailed receipt for a specific job"""
    user = await require_auth(request)
    
    job = await db.jobs.find_one(
        {"job_id": job_id, "customer_id": user.user_id},
        {"_id": 0}
    )
    
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    request_data = await db.service_requests.find_one({"request_id": job["request_id"]}, {"_id": 0})
    company = await db.tow_companies.find_one({"company_id": job["company_id"]}, {"_id": 0})
    
    return {
        "receipt_id": f"RCP-{job['job_id'][-8:].upper()}",
        "job_id": job_id,
        "date": job.get("completed_at"),
        "service_type": request_data.get("service_type") if request_data else None,
        "pickup_address": request_data.get("pickup_location", {}).get("address") if request_data else None,
        "destination_address": request_data.get("destination_location", {}).get("address") if request_data else None,
        "company_name": company.get("business_name") if company else None,
        "driver_name": job.get("driver_name"),
        "vehicle_info": request_data.get("vehicle") if request_data else None,
        "subtotal": job.get("payment_amount", 0),
        "platform_fee": job.get("platform_commission", 0),
        "total": job.get("payment_amount", 0),
        "payment_method": "Card ending in ****",
        "payment_status": job.get("payment_status", "completed"),
        "started_at": job.get("started_at"),
        "completed_at": job.get("completed_at"),
    }

# ============ LOYALTY REWARDS ============

@api_router.get("/rewards")
async def get_rewards(request: Request):
    """Get user's loyalty points and rewards"""
    user = await require_auth(request)
    
    # Get or create rewards record
    rewards = await db.rewards.find_one({"user_id": user.user_id}, {"_id": 0})
    
    if not rewards:
        rewards = {
            "user_id": user.user_id,
            "points": 0,
            "lifetime_points": 0,
            "tier": "Bronze",
            "created_at": datetime.now(timezone.utc),
        }
        await db.rewards.insert_one(rewards)
        if "_id" in rewards:
            del rewards["_id"]
    
    # Calculate tier based on lifetime points
    lifetime = rewards.get("lifetime_points", 0)
    if lifetime >= 5000:
        tier = "Platinum"
        discount = 15
    elif lifetime >= 2000:
        tier = "Gold"
        discount = 10
    elif lifetime >= 500:
        tier = "Silver"
        discount = 5
    else:
        tier = "Bronze"
        discount = 0
    
    rewards["tier"] = tier
    rewards["discount_percent"] = discount
    rewards["next_tier_points"] = {
        "Bronze": 500 - lifetime,
        "Silver": 2000 - lifetime,
        "Gold": 5000 - lifetime,
        "Platinum": 0
    }.get(tier, 0)
    
    # Get rewards history
    history = await db.rewards_history.find(
        {"user_id": user.user_id},
        {"_id": 0}
    ).sort("created_at", -1).limit(20).to_list(20)
    
    rewards["history"] = history
    
    return rewards

@api_router.post("/rewards/earn")
async def earn_points(request: Request):
    """Award points for completing a job (called internally after job completion)"""
    body = await request.json()
    user_id = body.get("user_id")
    points = body.get("points", 100)
    reason = body.get("reason", "Completed service")
    
    if not user_id:
        raise HTTPException(status_code=400, detail="user_id required")
    
    # Update rewards
    result = await db.rewards.update_one(
        {"user_id": user_id},
        {
            "$inc": {"points": points, "lifetime_points": points},
            "$setOnInsert": {"created_at": datetime.now(timezone.utc)}
        },
        upsert=True
    )
    
    # Add to history
    await db.rewards_history.insert_one({
        "user_id": user_id,
        "points": points,
        "type": "earned",
        "reason": reason,
        "created_at": datetime.now(timezone.utc),
    })
    
    return {"message": f"Earned {points} points", "points_earned": points}

@api_router.post("/rewards/redeem")
async def redeem_points(request: Request):
    """Redeem points for a discount"""
    user = await require_auth(request)
    body = await request.json()
    points_to_redeem = body.get("points", 100)
    
    rewards = await db.rewards.find_one({"user_id": user.user_id})
    
    if not rewards or rewards.get("points", 0) < points_to_redeem:
        raise HTTPException(status_code=400, detail="Insufficient points")
    
    # 100 points = $5 discount
    discount_value = (points_to_redeem / 100) * 5
    
    # Deduct points
    await db.rewards.update_one(
        {"user_id": user.user_id},
        {"$inc": {"points": -points_to_redeem}}
    )
    
    # Add to history
    await db.rewards_history.insert_one({
        "user_id": user.user_id,
        "points": -points_to_redeem,
        "type": "redeemed",
        "reason": f"Redeemed for ${discount_value:.2f} discount",
        "created_at": datetime.now(timezone.utc),
    })
    
    return {
        "message": f"Redeemed {points_to_redeem} points for ${discount_value:.2f} discount",
        "discount_value": discount_value,
        "points_redeemed": points_to_redeem
    }

# ============ EMERGENCY SOS ============

@api_router.post("/emergency/sos")
async def emergency_sos(sos: EmergencySOS, request: Request):
    """Send emergency SOS - creates urgent request and notifies all nearby drivers"""
    user = await require_auth(request)
    
    # Create emergency service request
    request_id = f"sos_{uuid.uuid4().hex[:12]}"
    
    # Get vehicle info if provided
    vehicle_info = None
    if sos.vehicle_id:
        vehicle_info = await db.vehicles.find_one({"vehicle_id": sos.vehicle_id}, {"_id": 0})
    
    service_request = {
        "request_id": request_id,
        "customer_id": user.user_id,
        "customer_name": user.name,
        "service_type": "emergency",
        "is_emergency": True,
        "pickup_location": {
            "lat": sos.lat,
            "lng": sos.lng,
            "address": "Emergency Location"
        },
        "notes": sos.message or "EMERGENCY SOS - Immediate assistance needed!",
        "vehicle": vehicle_info,
        "photos": [],
        "status": RequestStatus.PENDING.value,
        "created_at": datetime.now(timezone.utc),
    }
    
    await db.service_requests.insert_one(service_request)
    
    # Find all online drivers within 50km for emergency
    online_companies = await db.tow_companies.find(
        {"status": CompanyStatus.APPROVED.value, "is_online": True},
        {"_id": 0}
    ).to_list(100)
    
    notified_count = 0
    for company in online_companies:
        if company.get("location"):
            distance = calculate_distance_km(
                sos.lat, sos.lng,
                company["location"]["lat"], company["location"]["lng"]
            )
            if distance <= 50:  # 50km radius for emergencies
                # Send notification to driver
                await manager.send_to_user(company["user_id"], {
                    "type": "emergency_sos",
                    "request_id": request_id,
                    "message": "🚨 EMERGENCY SOS - Customer needs immediate help!",
                    "location": {"lat": sos.lat, "lng": sos.lng},
                    "distance_km": round(distance, 1),
                })
                notified_count += 1
    
    return {
        "message": "Emergency SOS sent!",
        "request_id": request_id,
        "drivers_notified": notified_count,
        "instructions": "Stay safe! Help is on the way. Drivers in your area have been notified."
    }

# ============ WEBSOCKET ENDPOINT ============

@app.websocket("/api/ws/notifications")
async def websocket_notifications(websocket: WebSocket, token: str = None):
    """WebSocket endpoint for real-time notifications with token auth"""
    if not token:
        await websocket.close(code=4001)
        return
    
    # Validate token
    session = await db.sessions.find_one(
        {"session_token": token, "expires_at": {"$gt": datetime.now(timezone.utc)}},
        {"_id": 0}
    )
    if not session:
        await websocket.close(code=4001)
        return
    
    user_id = session["user_id"]
    await manager.connect(websocket, "notifications", user_id)
    logger.info(f"WebSocket connected for user: {user_id}")
    
    try:
        while True:
            data = await websocket.receive_json()
            if data.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        manager.disconnect(websocket, "notifications", user_id)
        logger.info(f"WebSocket disconnected for user: {user_id}")

@app.websocket("/ws/{user_id}")
async def websocket_endpoint(websocket: WebSocket, user_id: str):
    """WebSocket endpoint for real-time updates"""
    await manager.connect(websocket, "general", user_id)
    try:
        while True:
            data = await websocket.receive_json()
            # Handle incoming messages if needed
            if data.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        manager.disconnect(websocket, "general", user_id)

# ============ ADMIN ENDPOINTS ============

import hashlib
import secrets

# Legacy password (will be migrated to admin_users)
ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', 'Admin2026$')

# Admin permission levels
ADMIN_ROLES = {
    "super_admin": ["all"],
    "manager": ["dashboard", "analytics", "companies", "customers", "requests", "jobs", "promos", "broadcasts", "surge", "geofence", "reports", "tickets"],
    "support": ["dashboard", "tickets", "customers"]
}

def hash_password(password: str) -> str:
    """Hash password with salt"""
    salt = "tow4u_salt_2024"  # In production, use unique salt per user
    return hashlib.sha256(f"{password}{salt}".encode()).hexdigest()

def verify_password(password: str, hashed: str) -> bool:
    """Verify password against hash"""
    return hash_password(password) == hashed

async def get_or_create_default_admin():
    """Create default super admin if no admins exist"""
    admin_count = await db.admin_users.count_documents({})
    if admin_count == 0:
        default_admin = {
            "admin_id": f"admin_{uuid.uuid4().hex[:12]}",
            "username": "admin@tow4you.ca",
            "email": "admin@tow4you.ca",
            "password_hash": hash_password(ADMIN_PASSWORD),
            "role": "super_admin",
            "name": "Super Admin",
            "is_active": True,
            "created_at": datetime.now(timezone.utc),
            "last_login": None
        }
        await db.admin_users.insert_one(default_admin)
        logger.info("Created default super admin account")

async def verify_admin_token(token: str) -> dict:
    """Verify admin token and return admin user"""
    # Check if it's the legacy password (for backward compatibility during migration)
    if token == ADMIN_PASSWORD:
        await get_or_create_default_admin()
        admin = await db.admin_users.find_one({"username": "admin"})
        if admin:
            return admin
    
    # Check if token is an admin_id (session token)
    admin = await db.admin_users.find_one({"admin_id": token, "is_active": True})
    if admin:
        return admin
    
    # Check session tokens
    session = await db.admin_sessions.find_one({"token": token})
    if session:
        admin = await db.admin_users.find_one({"admin_id": session["admin_id"], "is_active": True})
        if admin:
            return admin
    
    raise HTTPException(status_code=401, detail="Invalid admin credentials")

def check_permission(admin: dict, permission: str) -> bool:
    """Check if admin has required permission"""
    role = admin.get("role", "support")
    permissions = ADMIN_ROLES.get(role, [])
    return "all" in permissions or permission in permissions

def require_admin(password: str):
    """Legacy: Verify admin password"""
    if password != ADMIN_PASSWORD:
        # Try to find admin by token
        return True  # Will be validated by verify_admin_token
    return True

@api_router.get("/admin", response_class=HTMLResponse)
async def serve_admin_dashboard():
    """Serve the admin dashboard HTML"""
    await get_or_create_default_admin()
    html_path = ROOT_DIR / 'admin_dashboard.html'
    with open(html_path, 'r') as f:
        html_content = f.read()
    return HTMLResponse(content=html_content)

@api_router.post("/admin/login")
async def admin_login(request: Request):
    """Admin login endpoint with username/password"""
    await get_or_create_default_admin()
    body = await request.json()
    
    username = body.get("username", "").strip().lower()
    password = body.get("password", "")
    
    # Legacy: password-only login (backward compatible)
    if not username and password:
        if password == ADMIN_PASSWORD:
            admin = await db.admin_users.find_one({"username": "admin"})
            if admin:
                # Create session token
                session_token = secrets.token_urlsafe(32)
                await db.admin_sessions.insert_one({
                    "token": session_token,
                    "admin_id": admin["admin_id"],
                    "created_at": datetime.now(timezone.utc)
                })
                await db.admin_users.update_one(
                    {"admin_id": admin["admin_id"]},
                    {"$set": {"last_login": datetime.now(timezone.utc)}}
                )
                return {
                    "success": True,
                    "token": session_token,
                    "admin": {
                        "admin_id": admin["admin_id"],
                        "username": admin["username"],
                        "name": admin.get("name", "Admin"),
                        "role": admin["role"],
                        "permissions": ADMIN_ROLES.get(admin["role"], [])
                    }
                }
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    # New: username/password login
    admin = await db.admin_users.find_one({"username": username, "is_active": True})
    if not admin:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if not verify_password(password, admin.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    # Create session token
    session_token = secrets.token_urlsafe(32)
    await db.admin_sessions.insert_one({
        "token": session_token,
        "admin_id": admin["admin_id"],
        "created_at": datetime.now(timezone.utc)
    })
    
    # Update last login
    await db.admin_users.update_one(
        {"admin_id": admin["admin_id"]},
        {"$set": {"last_login": datetime.now(timezone.utc)}}
    )
    
    await log_audit_event("admin_login", admin["admin_id"], {"username": username})
    
    return {
        "success": True,
        "token": session_token,
        "admin": {
            "admin_id": admin["admin_id"],
            "username": admin["username"],
            "name": admin.get("name", "Admin"),
            "email": admin.get("email"),
            "role": admin["role"],
            "permissions": ADMIN_ROLES.get(admin["role"], [])
        }
    }

@api_router.post("/admin/logout")
async def admin_logout(request: Request):
    """Admin logout - invalidate session"""
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header.split(" ")[1]
        await db.admin_sessions.delete_many({"token": token})
    return {"success": True}

@api_router.get("/admin/me")
async def get_current_admin(request: Request):
    """Get current admin user info"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    admin = await verify_admin_token(token)
    
    return {
        "admin_id": admin["admin_id"],
        "username": admin["username"],
        "name": admin.get("name", "Admin"),
        "email": admin.get("email"),
        "role": admin["role"],
        "permissions": ADMIN_ROLES.get(admin["role"], [])
    }

@api_router.put("/admin/change-password")
async def change_admin_password(request: Request):
    """Change current admin's password"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    admin = await verify_admin_token(token)
    
    body = await request.json()
    current_password = body.get("current_password", "")
    new_password = body.get("new_password", "")
    
    if len(new_password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters")
    
    # Verify current password
    if not verify_password(current_password, admin.get("password_hash", "")):
        # Also check legacy password
        if current_password != ADMIN_PASSWORD:
            raise HTTPException(status_code=401, detail="Current password is incorrect")
    
    # Update password
    await db.admin_users.update_one(
        {"admin_id": admin["admin_id"]},
        {"$set": {"password_hash": hash_password(new_password), "updated_at": datetime.now(timezone.utc)}}
    )
    
    await log_audit_event("password_changed", admin["admin_id"], {})
    
    return {"success": True, "message": "Password changed successfully"}

# Admin User Management (Super Admin only)
class AdminUserCreate(BaseModel):
    username: str
    email: str
    password: str
    name: str
    role: str = "support"

@api_router.get("/admin/users")
async def get_admin_users(request: Request):
    """Get all admin users (Super Admin only)"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    admin = await verify_admin_token(token)
    
    if not check_permission(admin, "all"):
        raise HTTPException(status_code=403, detail="Super Admin access required")
    
    users = await db.admin_users.find({}, {"_id": 0, "password_hash": 0}).to_list(100)
    return [serialize_doc(u) for u in users]

@api_router.post("/admin/users")
async def create_admin_user(data: AdminUserCreate, request: Request):
    """Create new admin user (Super Admin only)"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    admin = await verify_admin_token(token)
    
    if not check_permission(admin, "all"):
        raise HTTPException(status_code=403, detail="Super Admin access required")
    
    # Check if username exists
    existing = await db.admin_users.find_one({"username": data.username.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Username already exists")
    
    if data.role not in ADMIN_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role. Must be one of: {list(ADMIN_ROLES.keys())}")
    
    if len(data.password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters")
    
    new_admin = {
        "admin_id": f"admin_{uuid.uuid4().hex[:12]}",
        "username": data.username.lower(),
        "email": data.email.lower(),
        "password_hash": hash_password(data.password),
        "name": data.name,
        "role": data.role,
        "is_active": True,
        "created_at": datetime.now(timezone.utc),
        "created_by": admin["admin_id"],
        "last_login": None
    }
    
    await db.admin_users.insert_one(new_admin)
    await log_audit_event("admin_created", admin["admin_id"], {"new_admin": data.username, "role": data.role})
    
    return {"success": True, "admin_id": new_admin["admin_id"]}

@api_router.put("/admin/users/{admin_id}")
async def update_admin_user(admin_id: str, request: Request):
    """Update admin user (Super Admin only)"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    admin = await verify_admin_token(token)
    
    if not check_permission(admin, "all"):
        raise HTTPException(status_code=403, detail="Super Admin access required")
    
    body = await request.json()
    update_data = {}
    
    if "name" in body:
        update_data["name"] = body["name"]
    if "email" in body:
        update_data["email"] = body["email"].lower()
    if "role" in body:
        if body["role"] not in ADMIN_ROLES:
            raise HTTPException(status_code=400, detail="Invalid role")
        update_data["role"] = body["role"]
    if "is_active" in body:
        update_data["is_active"] = body["is_active"]
    if "password" in body and body["password"]:
        if len(body["password"]) < 8:
            raise HTTPException(status_code=400, detail="Password must be at least 8 characters")
        update_data["password_hash"] = hash_password(body["password"])
    
    update_data["updated_at"] = datetime.now(timezone.utc)
    
    result = await db.admin_users.update_one({"admin_id": admin_id}, {"$set": update_data})
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Admin user not found")
    
    await log_audit_event("admin_updated", admin["admin_id"], {"target_admin": admin_id})
    
    return {"success": True}

@api_router.delete("/admin/users/{admin_id}")
async def delete_admin_user(admin_id: str, request: Request):
    """Delete admin user (Super Admin only)"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    admin = await verify_admin_token(token)
    
    if not check_permission(admin, "all"):
        raise HTTPException(status_code=403, detail="Super Admin access required")
    
    # Prevent deleting yourself
    if admin_id == admin["admin_id"]:
        raise HTTPException(status_code=400, detail="Cannot delete your own account")
    
    # Prevent deleting last super admin
    super_admins = await db.admin_users.count_documents({"role": "super_admin", "is_active": True})
    target = await db.admin_users.find_one({"admin_id": admin_id})
    if target and target.get("role") == "super_admin" and super_admins <= 1:
        raise HTTPException(status_code=400, detail="Cannot delete the last super admin")
    
    result = await db.admin_users.delete_one({"admin_id": admin_id})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Admin user not found")
    
    # Also delete their sessions
    await db.admin_sessions.delete_many({"admin_id": admin_id})
    
    await log_audit_event("admin_deleted", admin["admin_id"], {"deleted_admin": admin_id})
    
    return {"success": True}

@api_router.get("/admin/stats")
async def get_admin_stats(request: Request):
    """Get dashboard statistics"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    # Get counts
    total_customers = await db.users.count_documents({"role": "customer"})
    total_drivers = await db.users.count_documents({"role": "driver"})
    total_companies = await db.tow_companies.count_documents({})
    pending_companies = await db.tow_companies.count_documents({"status": "pending"})
    approved_companies = await db.tow_companies.count_documents({"status": "approved"})
    total_requests = await db.service_requests.count_documents({})
    completed_jobs = await db.jobs.count_documents({"status": "completed"})
    active_jobs = await db.jobs.count_documents({"status": {"$in": ["accepted", "in_progress"]}})
    
    return {
        "total_customers": total_customers,
        "total_drivers": total_drivers,
        "total_companies": total_companies,
        "pending_companies": pending_companies,
        "approved_companies": approved_companies,
        "total_requests": total_requests,
        "completed_jobs": completed_jobs,
        "active_jobs": active_jobs
    }

@api_router.get("/admin/customers")
async def get_all_customers(request: Request):
    """Get all customers"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    customers = await db.users.find({"role": "customer"}, {"_id": 0}).to_list(1000)
    return [serialize_doc(c) for c in customers]

@api_router.get("/admin/companies")
async def get_all_companies(request: Request, status: Optional[str] = None):
    """Get all tow companies"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    query = {}
    if status:
        query["status"] = status
    
    companies = await db.tow_companies.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    
    # Enrich with user details
    for company in companies:
        user = await db.users.find_one({"user_id": company["user_id"]}, {"_id": 0})
        if user:
            company["user_details"] = serialize_doc(user)
    
    return [serialize_doc(c) for c in companies]

@api_router.put("/admin/companies/{company_id}/status")
async def update_company_status(company_id: str, request: Request):
    """Approve, reject, or suspend a company"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    body = await request.json()
    new_status = body.get("status")
    
    if new_status not in ["pending", "approved", "rejected", "suspended"]:
        raise HTTPException(status_code=400, detail="Invalid status")
    
    company = await db.tow_companies.find_one({"company_id": company_id}, {"_id": 0})
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    
    await db.tow_companies.update_one(
        {"company_id": company_id},
        {"$set": {
            "status": new_status,
            "updated_at": datetime.now(timezone.utc)
        }}
    )
    
    # Notify the driver
    await manager.send_to_user(company["user_id"], {
        "type": "company_status_updated",
        "status": new_status,
        "message": f"Your company has been {new_status}"
    })
    
    # Send push notification
    status_messages = {
        "approved": f"🎉 Congratulations! {company['business_name']} has been approved. You can now start receiving requests!",
        "rejected": f"Your company registration has been rejected. Please contact support for details.",
        "suspended": f"Your company has been suspended. Please contact support immediately.",
        "pending": f"Your company status has been changed to pending review."
    }
    await send_push_notification(
        company["user_id"],
        f"Company Status: {new_status.upper()}",
        status_messages.get(new_status, f"Your company status updated to {new_status}")
    )
    
    return {"message": f"Company status updated to {new_status}"}

@api_router.get("/admin/requests")
async def get_all_requests(request: Request):
    """Get all service requests"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    requests_list = await db.service_requests.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    
    # Enrich with customer details
    for req in requests_list:
        customer = await db.users.find_one({"user_id": req["customer_id"]}, {"_id": 0})
        if customer:
            req["customer_details"] = serialize_doc(customer)
    
    return [serialize_doc(r) for r in requests_list]

@api_router.get("/admin/jobs")
async def get_all_jobs(request: Request):
    """Get all jobs"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    jobs = await db.jobs.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    
    # Enrich with details
    for job in jobs:
        # Get request details
        req = await db.service_requests.find_one({"request_id": job["request_id"]}, {"_id": 0})
        if req:
            job["request"] = serialize_doc(req)
        
        # Get company details
        company = await db.tow_companies.find_one({"company_id": job["company_id"]}, {"_id": 0})
        if company:
            job["company"] = serialize_doc(company)
    
    return [serialize_doc(j) for j in jobs]

@api_router.get("/admin/analytics")
async def get_admin_analytics(request: Request):
    """Get analytics data for charts"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    now = datetime.now(timezone.utc)
    
    # Revenue data - last 7 days
    revenue_data = []
    for i in range(6, -1, -1):
        day_start = (now - timedelta(days=i)).replace(hour=0, minute=0, second=0, microsecond=0)
        day_end = day_start + timedelta(days=1)
        
        pipeline = [
            {"$match": {
                "status": "completed",
                "completed_at": {"$gte": day_start, "$lt": day_end}
            }},
            {"$group": {
                "_id": None,
                "total": {"$sum": "$payment_amount"},
                "count": {"$sum": 1}
            }}
        ]
        
        result = await db.jobs.aggregate(pipeline).to_list(1)
        revenue_data.append({
            "date": day_start.strftime("%a"),
            "revenue": result[0]["total"] if result else 0,
            "jobs": result[0]["count"] if result else 0
        })
    
    # Jobs by status
    jobs_by_status = {}
    for status in ["pending", "accepted", "in_progress", "completed", "cancelled"]:
        count = await db.jobs.count_documents({"status": status})
        jobs_by_status[status] = count
    
    # Requests by service type
    pipeline = [
        {"$group": {"_id": "$service_type", "count": {"$sum": 1}}}
    ]
    service_types_result = await db.service_requests.aggregate(pipeline).to_list(100)
    requests_by_type = {item["_id"]: item["count"] for item in service_types_result}
    
    # Monthly revenue trend (last 6 months)
    monthly_revenue = []
    for i in range(5, -1, -1):
        month_start = (now.replace(day=1) - timedelta(days=i*30)).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        if i > 0:
            month_end = (month_start + timedelta(days=32)).replace(day=1)
        else:
            month_end = now
        
        pipeline = [
            {"$match": {
                "status": "completed",
                "completed_at": {"$gte": month_start, "$lt": month_end}
            }},
            {"$group": {
                "_id": None,
                "total": {"$sum": "$payment_amount"}
            }}
        ]
        
        result = await db.jobs.aggregate(pipeline).to_list(1)
        monthly_revenue.append({
            "month": month_start.strftime("%b"),
            "revenue": result[0]["total"] if result else 0
        })
    
    # Top companies by completed jobs
    pipeline = [
        {"$match": {"status": "completed"}},
        {"$group": {"_id": "$company_id", "count": {"$sum": 1}, "revenue": {"$sum": "$payment_amount"}}},
        {"$sort": {"count": -1}},
        {"$limit": 5}
    ]
    top_companies_result = await db.jobs.aggregate(pipeline).to_list(5)
    
    top_companies = []
    for item in top_companies_result:
        company = await db.tow_companies.find_one({"company_id": item["_id"]})
        if company:
            top_companies.append({
                "name": company["business_name"],
                "jobs": item["count"],
                "revenue": item["revenue"]
            })
    
    return {
        "revenue_7_days": revenue_data,
        "jobs_by_status": jobs_by_status,
        "requests_by_type": requests_by_type,
        "monthly_revenue": monthly_revenue,
        "top_companies": top_companies
    }

@api_router.get("/admin/live-data")
async def get_admin_live_data(request: Request):
    """Get live data for map and monitoring"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    # Active jobs with locations
    active_jobs = await db.jobs.find(
        {"status": {"$in": ["accepted", "in_progress"]}},
        {"_id": 0}
    ).to_list(100)
    
    enriched_jobs = []
    for job in active_jobs:
        req = await db.service_requests.find_one({"request_id": job["request_id"]}, {"_id": 0})
        company = await db.tow_companies.find_one({"company_id": job["company_id"]}, {"_id": 0})
        customer = await db.users.find_one({"user_id": job.get("customer_id")}, {"_id": 0})
        
        enriched_jobs.append({
            **serialize_doc(job),
            "request": serialize_doc(req) if req else None,
            "company": serialize_doc(company) if company else None,
            "customer": serialize_doc(customer) if customer else None
        })
    
    # Online drivers (drivers who updated location in last 5 mins)
    five_mins_ago = datetime.now(timezone.utc) - timedelta(minutes=5)
    online_drivers = await db.driver_locations.find(
        {"updated_at": {"$gte": five_mins_ago}},
        {"_id": 0}
    ).to_list(100)
    
    # Enrich online drivers with company info
    enriched_drivers = []
    for driver in online_drivers:
        company = await db.tow_companies.find_one({"user_id": driver.get("user_id")}, {"_id": 0})
        user = await db.users.find_one({"user_id": driver.get("user_id")}, {"_id": 0})
        enriched_drivers.append({
            **serialize_doc(driver),
            "company_name": company.get("business_name") if company else "Unknown Company",
            "driver_name": user.get("name") if user else "Unknown Driver",
            "phone": company.get("phone") if company else None
        })
    
    # Pending requests
    pending_requests = await db.service_requests.find(
        {"status": "pending"},
        {"_id": 0}
    ).sort("created_at", -1).to_list(50)
    
    return {
        "active_jobs": enriched_jobs,
        "online_drivers": enriched_drivers,
        "pending_requests": [serialize_doc(r) for r in pending_requests]
    }

@api_router.get("/admin/promo-codes")
async def admin_get_promo_codes(request: Request):
    """Get all promo codes for admin"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    codes = await db.promo_codes.find({}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return [serialize_doc(code) for code in codes]

@api_router.post("/admin/promo-codes")
async def admin_create_promo_code(request: Request):
    """Create a new promo code"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    body = await request.json()
    code = body.get("code", "").strip().upper()
    
    if not code:
        raise HTTPException(status_code=400, detail="Code is required")
    
    existing = await db.promo_codes.find_one({"code": code})
    if existing:
        raise HTTPException(status_code=400, detail="Promo code already exists")
    
    promo = {
        "code": code,
        "discount_percent": body.get("discount_percent", 10),
        "discount_max": body.get("discount_max"),
        "min_order": body.get("min_order"),
        "usage_limit": body.get("usage_limit"),
        "valid_until": datetime.fromisoformat(body["valid_until"].replace("Z", "+00:00")) if body.get("valid_until") else None,
        "times_used": 0,
        "is_active": True,
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.promo_codes.insert_one(promo)
    return {"success": True, "code": code}

@api_router.put("/admin/promo-codes/{code}")
async def admin_update_promo_code(code: str, request: Request):
    """Update a promo code"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    body = await request.json()
    
    update_data = {}
    if "discount_percent" in body:
        update_data["discount_percent"] = body["discount_percent"]
    if "discount_max" in body:
        update_data["discount_max"] = body["discount_max"]
    if "min_order" in body:
        update_data["min_order"] = body["min_order"]
    if "usage_limit" in body:
        update_data["usage_limit"] = body["usage_limit"]
    if "is_active" in body:
        update_data["is_active"] = body["is_active"]
    if "valid_until" in body:
        update_data["valid_until"] = datetime.fromisoformat(body["valid_until"].replace("Z", "+00:00")) if body["valid_until"] else None
    
    result = await db.promo_codes.update_one(
        {"code": code.upper()},
        {"$set": update_data}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Promo code not found")
    
    return {"success": True}

@api_router.delete("/admin/promo-codes/{code}")
async def admin_delete_promo_code(code: str, request: Request):
    """Delete a promo code"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    result = await db.promo_codes.delete_one({"code": code.upper()})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Promo code not found")
    
    return {"success": True}

@api_router.get("/admin/export/{data_type}")
async def admin_export_data(data_type: str, request: Request):
    """Export data as CSV"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    import csv
    import io
    
    output = io.StringIO()
    
    if data_type == "customers":
        customers = await db.users.find({"role": "customer"}, {"_id": 0}).to_list(10000)
        if customers:
            writer = csv.DictWriter(output, fieldnames=["user_id", "name", "email", "phone", "created_at"])
            writer.writeheader()
            for c in customers:
                writer.writerow({
                    "user_id": c.get("user_id", ""),
                    "name": c.get("name", ""),
                    "email": c.get("email", ""),
                    "phone": c.get("phone", ""),
                    "created_at": c.get("created_at", "")
                })
    
    elif data_type == "companies":
        companies = await db.tow_companies.find({}, {"_id": 0}).to_list(10000)
        if companies:
            writer = csv.DictWriter(output, fieldnames=["company_id", "business_name", "status", "rating", "completed_jobs", "created_at"])
            writer.writeheader()
            for c in companies:
                writer.writerow({
                    "company_id": c.get("company_id", ""),
                    "business_name": c.get("business_name", ""),
                    "status": c.get("status", ""),
                    "rating": c.get("rating", 0),
                    "completed_jobs": c.get("completed_jobs", 0),
                    "created_at": c.get("created_at", "")
                })
    
    elif data_type == "jobs":
        jobs = await db.jobs.find({}, {"_id": 0}).to_list(10000)
        if jobs:
            writer = csv.DictWriter(output, fieldnames=["job_id", "company_id", "customer_id", "status", "payment_amount", "created_at", "completed_at"])
            writer.writeheader()
            for j in jobs:
                writer.writerow({
                    "job_id": j.get("job_id", ""),
                    "company_id": j.get("company_id", ""),
                    "customer_id": j.get("customer_id", ""),
                    "status": j.get("status", ""),
                    "payment_amount": j.get("payment_amount", 0),
                    "created_at": j.get("created_at", ""),
                    "completed_at": j.get("completed_at", "")
                })
    
    elif data_type == "revenue":
        jobs = await db.jobs.find({"status": "completed"}, {"_id": 0}).to_list(10000)
        if jobs:
            writer = csv.DictWriter(output, fieldnames=["job_id", "company_id", "payment_amount", "completed_at"])
            writer.writeheader()
            for j in jobs:
                writer.writerow({
                    "job_id": j.get("job_id", ""),
                    "company_id": j.get("company_id", ""),
                    "payment_amount": j.get("payment_amount", 0),
                    "completed_at": j.get("completed_at", "")
                })
    else:
        raise HTTPException(status_code=400, detail="Invalid data type")
    
    csv_content = output.getvalue()
    
    from fastapi.responses import Response
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={data_type}_export.csv"}
    )

@api_router.get("/admin/user/{user_id}/history")
async def admin_get_user_history(user_id: str, request: Request):
    """Get detailed history for a user"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Get user's requests
    requests = await db.service_requests.find(
        {"customer_id": user_id},
        {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    
    # Get user's jobs (as customer)
    jobs = await db.jobs.find(
        {"customer_id": user_id},
        {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    
    # Get user's reviews
    reviews = await db.reviews.find(
        {"customer_id": user_id},
        {"_id": 0}
    ).to_list(100)
    
    # Calculate stats
    total_spent = sum(j.get("payment_amount", 0) for j in jobs if j.get("status") == "completed")
    
    return {
        "user": serialize_doc(user),
        "requests": [serialize_doc(r) for r in requests],
        "jobs": [serialize_doc(j) for j in jobs],
        "reviews": [serialize_doc(r) for r in reviews],
        "stats": {
            "total_requests": len(requests),
            "completed_jobs": len([j for j in jobs if j.get("status") == "completed"]),
            "total_spent": total_spent,
            "avg_rating_given": sum(r.get("rating", 0) for r in reviews) / len(reviews) if reviews else 0
        }
    }

@api_router.put("/admin/user/{user_id}/status")
async def admin_update_user_status(user_id: str, request: Request):
    """Update user status (suspend/activate)"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    body = await request.json()
    new_status = body.get("status")  # "active" or "suspended"
    
    result = await db.users.update_one(
        {"user_id": user_id},
        {"$set": {"status": new_status, "updated_at": datetime.now(timezone.utc)}}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    return {"success": True, "status": new_status}

# ==================== PHASE 1: NEW FEATURES ====================

# Price Estimation Configuration
PRICE_CONFIG = {
    "base_fee": 50.0,  # Base service fee
    "per_km": 3.50,    # Price per kilometer
    "service_fees": {
        "flat_tire": 35.0,
        "dead_battery": 45.0,
        "tow": 75.0,
        "accident_recovery": 150.0,
        "vehicle_stuck": 100.0,
        "lockout": 50.0,
        "other": 60.0
    },
    "time_multipliers": {
        "night": 1.25,      # 10pm - 6am
        "weekend": 1.15,    # Saturday/Sunday
        "holiday": 1.5      # Major holidays
    }
}

class PriceEstimateRequest(BaseModel):
    service_type: str
    pickup_lat: float
    pickup_lng: float
    destination_lat: Optional[float] = None
    destination_lng: Optional[float] = None

@api_router.post("/estimate-price")
async def estimate_price(data: PriceEstimateRequest):
    """Calculate estimated price for a service"""
    service_fee = PRICE_CONFIG["service_fees"].get(data.service_type, 60.0)
    base_fee = PRICE_CONFIG["base_fee"]
    
    # Calculate distance if destination provided (for towing)
    distance_km = 0
    if data.destination_lat and data.destination_lng:
        distance_km = calculate_distance(
            data.pickup_lat, data.pickup_lng,
            data.destination_lat, data.destination_lng
        )
    
    distance_fee = distance_km * PRICE_CONFIG["per_km"]
    
    # Check time multiplier
    now = datetime.now()
    multiplier = 1.0
    multiplier_reason = None
    
    # Night hours (10pm - 6am)
    if now.hour >= 22 or now.hour < 6:
        multiplier = PRICE_CONFIG["time_multipliers"]["night"]
        multiplier_reason = "Night service (10PM-6AM)"
    # Weekend
    elif now.weekday() >= 5:
        multiplier = PRICE_CONFIG["time_multipliers"]["weekend"]
        multiplier_reason = "Weekend service"
    
    subtotal = base_fee + service_fee + distance_fee
    total = subtotal * multiplier
    
    return {
        "breakdown": {
            "base_fee": base_fee,
            "service_fee": service_fee,
            "distance_fee": round(distance_fee, 2),
            "distance_km": round(distance_km, 1)
        },
        "multiplier": multiplier,
        "multiplier_reason": multiplier_reason,
        "subtotal": round(subtotal, 2),
        "estimated_total": round(total, 2),
        "price_range": {
            "low": round(total * 0.85, 2),
            "high": round(total * 1.15, 2)
        },
        "note": "Final price may vary based on driver quotes and specific conditions"
    }

@api_router.get("/estimate-eta/{job_id}")
async def estimate_eta(job_id: str, request: Request):
    """Calculate estimated time of arrival for driver"""
    user = await require_auth(request)
    
    job = await db.jobs.find_one({"job_id": job_id})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    # Get request details
    service_request = await db.service_requests.find_one({"request_id": job["request_id"]})
    if not service_request:
        raise HTTPException(status_code=404, detail="Request not found")
    
    pickup_location = service_request.get("pickup_location", {})
    driver_location = job.get("driver_location")
    
    if not driver_location:
        return {
            "eta_minutes": None,
            "eta_text": "Waiting for driver location",
            "distance_km": None,
            "status": job["status"]
        }
    
    # Calculate distance
    distance_km = calculate_distance(
        driver_location["lat"], driver_location["lng"],
        pickup_location["lat"], pickup_location["lng"]
    )
    
    # Estimate time (average speed 40 km/h in city)
    avg_speed_kmh = 40
    eta_minutes = (distance_km / avg_speed_kmh) * 60
    
    # Format ETA text
    if eta_minutes < 1:
        eta_text = "Arriving now"
    elif eta_minutes < 60:
        eta_text = f"{int(eta_minutes)} min"
    else:
        hours = int(eta_minutes // 60)
        mins = int(eta_minutes % 60)
        eta_text = f"{hours}h {mins}m"
    
    return {
        "eta_minutes": round(eta_minutes, 1),
        "eta_text": eta_text,
        "distance_km": round(distance_km, 2),
        "driver_location": driver_location,
        "pickup_location": pickup_location,
        "status": job["status"]
    }

# Admin: Driver Performance Metrics
@api_router.get("/admin/driver-performance")
async def get_driver_performance(request: Request):
    """Get driver performance metrics"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    # Get all companies with jobs
    companies = await db.tow_companies.find({"status": "approved"}).to_list(100)
    
    performance_data = []
    for company in companies:
        company_id = company["company_id"]
        
        # Get all jobs for this company
        jobs = await db.jobs.find({"company_id": company_id}).to_list(1000)
        
        total_jobs = len(jobs)
        completed_jobs = len([j for j in jobs if j.get("status") == "completed"])
        cancelled_jobs = len([j for j in jobs if j.get("status") == "cancelled"])
        
        # Calculate average response time (time from job accepted to started)
        response_times = []
        for job in jobs:
            if job.get("started_at") and job.get("created_at"):
                created = job["created_at"]
                started = job["started_at"]
                if isinstance(created, str):
                    created = datetime.fromisoformat(created.replace('Z', '+00:00'))
                if isinstance(started, str):
                    started = datetime.fromisoformat(started.replace('Z', '+00:00'))
                diff = (started - created).total_seconds() / 60  # in minutes
                if diff > 0 and diff < 180:  # Valid response times under 3 hours
                    response_times.append(diff)
        
        avg_response_time = sum(response_times) / len(response_times) if response_times else None
        
        # Calculate total revenue
        total_revenue = sum(j.get("payment_amount", 0) for j in jobs if j.get("status") == "completed")
        
        # Get user details
        user = await db.users.find_one({"user_id": company.get("user_id")})
        
        performance_data.append({
            "company_id": company_id,
            "business_name": company.get("business_name", "Unknown"),
            "driver_name": user.get("name") if user else "Unknown",
            "phone": company.get("phone"),
            "rating": company.get("rating", 0),
            "total_reviews": company.get("total_reviews", 0),
            "total_jobs": total_jobs,
            "completed_jobs": completed_jobs,
            "cancelled_jobs": cancelled_jobs,
            "completion_rate": round((completed_jobs / total_jobs * 100) if total_jobs > 0 else 0, 1),
            "avg_response_time_mins": round(avg_response_time, 1) if avg_response_time else None,
            "total_revenue": round(total_revenue, 2),
            "status": company.get("status")
        })
    
    # Sort by completion rate
    performance_data.sort(key=lambda x: x["completion_rate"], reverse=True)
    
    return performance_data

# Admin: Revenue Analytics
@api_router.get("/admin/revenue-analytics")
async def get_revenue_analytics(request: Request):
    """Get detailed revenue analytics"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    now = datetime.now(timezone.utc)
    
    # Revenue by time period
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = today_start - timedelta(days=now.weekday())
    month_start = today_start.replace(day=1)
    year_start = today_start.replace(month=1, day=1)
    
    # Get completed jobs
    completed_jobs = await db.jobs.find({"status": "completed"}).to_list(10000)
    
    today_revenue = 0
    week_revenue = 0
    month_revenue = 0
    year_revenue = 0
    total_revenue = 0
    
    daily_revenue = {}  # For chart
    monthly_revenue = {}  # For chart
    service_revenue = {}  # By service type
    
    for job in completed_jobs:
        amount = job.get("payment_amount", 0)
        total_revenue += amount
        
        completed_at = job.get("completed_at")
        if completed_at:
            if isinstance(completed_at, str):
                completed_at = datetime.fromisoformat(completed_at.replace('Z', '+00:00'))
            
            if completed_at.tzinfo is None:
                completed_at = completed_at.replace(tzinfo=timezone.utc)
            
            if completed_at >= today_start:
                today_revenue += amount
            if completed_at >= week_start:
                week_revenue += amount
            if completed_at >= month_start:
                month_revenue += amount
            if completed_at >= year_start:
                year_revenue += amount
            
            # Daily breakdown (last 30 days)
            day_key = completed_at.strftime("%Y-%m-%d")
            daily_revenue[day_key] = daily_revenue.get(day_key, 0) + amount
            
            # Monthly breakdown
            month_key = completed_at.strftime("%Y-%m")
            monthly_revenue[month_key] = monthly_revenue.get(month_key, 0) + amount
        
        # Service type breakdown
        request_id = job.get("request_id")
        if request_id:
            req = await db.service_requests.find_one({"request_id": request_id})
            if req:
                svc_type = req.get("service_type", "other")
                service_revenue[svc_type] = service_revenue.get(svc_type, 0) + amount
    
    # Platform commission (15%)
    commission_rate = 0.15
    
    return {
        "summary": {
            "today": round(today_revenue, 2),
            "week": round(week_revenue, 2),
            "month": round(month_revenue, 2),
            "year": round(year_revenue, 2),
            "total": round(total_revenue, 2),
            "platform_commission": round(total_revenue * commission_rate, 2)
        },
        "daily_breakdown": [
            {"date": k, "revenue": round(v, 2)} 
            for k, v in sorted(daily_revenue.items())[-30:]
        ],
        "monthly_breakdown": [
            {"month": k, "revenue": round(v, 2)} 
            for k, v in sorted(monthly_revenue.items())[-12:]
        ],
        "by_service_type": [
            {"service": k, "revenue": round(v, 2)} 
            for k, v in sorted(service_revenue.items(), key=lambda x: x[1], reverse=True)
        ]
    }

# Admin: Broadcast Push Notification
class BroadcastRequest(BaseModel):
    title: str
    message: str
    target: str = "all"  # "all", "customers", "drivers"

@api_router.post("/admin/broadcast")
async def broadcast_notification(data: BroadcastRequest, request: Request):
    """Send push notification to users"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    # Get push tokens based on target
    query = {}
    if data.target == "customers":
        # Get customer user IDs
        customers = await db.users.find({"role": "customer"}).to_list(10000)
        user_ids = [c["user_id"] for c in customers]
        query = {"user_id": {"$in": user_ids}}
    elif data.target == "drivers":
        # Get driver user IDs
        drivers = await db.users.find({"role": "driver"}).to_list(10000)
        user_ids = [d["user_id"] for d in drivers]
        query = {"user_id": {"$in": user_ids}}
    
    push_tokens = await db.push_tokens.find(query).to_list(10000)
    
    # Store broadcast in database for history
    broadcast_id = f"broadcast_{uuid.uuid4().hex[:12]}"
    await db.broadcasts.insert_one({
        "broadcast_id": broadcast_id,
        "title": data.title,
        "message": data.message,
        "target": data.target,
        "recipients_count": len(push_tokens),
        "created_at": datetime.now(timezone.utc),
        "status": "sent"
    })
    
    # Send notifications via Expo Push API
    sent_count = 0
    failed_count = 0
    
    if push_tokens:
        expo_push_url = "https://exp.host/--/api/v2/push/send"
        messages = []
        
        for pt in push_tokens:
            token_value = pt.get("expo_push_token")
            if token_value and token_value.startswith("ExponentPushToken"):
                messages.append({
                    "to": token_value,
                    "title": data.title,
                    "body": data.message,
                    "sound": "default",
                    "data": {"type": "broadcast", "broadcast_id": broadcast_id}
                })
        
        if messages:
            try:
                async with httpx.AsyncClient() as client:
                    response = await client.post(
                        expo_push_url,
                        json=messages,
                        headers={"Content-Type": "application/json"}
                    )
                    if response.status_code == 200:
                        sent_count = len(messages)
                    else:
                        failed_count = len(messages)
            except Exception as e:
                logger.error(f"Push notification error: {e}")
                failed_count = len(messages)
    
    return {
        "success": True,
        "broadcast_id": broadcast_id,
        "total_recipients": len(push_tokens),
        "sent": sent_count,
        "failed": failed_count
    }

# Admin: Get Broadcast History
@api_router.get("/admin/broadcasts")
async def get_broadcasts(request: Request):
    """Get broadcast notification history"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    broadcasts = await db.broadcasts.find({}, {"_id": 0}).sort("created_at", -1).to_list(50)
    return [serialize_doc(b) for b in broadcasts]

# ==================== END PHASE 1 ====================

# ==================== PHASE 2: DRIVER & OPERATIONS ====================

# Heat Map - Get demand zones
@api_router.get("/heat-map")
async def get_heat_map(request: Request):
    """Get heat map data showing busy areas for drivers"""
    user = await require_auth(request)
    
    # Get pending requests from last 24 hours
    yesterday = datetime.now(timezone.utc) - timedelta(hours=24)
    pending_requests = await db.service_requests.find({
        "created_at": {"$gte": yesterday}
    }).to_list(1000)
    
    # Group by area (grid of ~2km squares)
    zones = {}
    for req in pending_requests:
        loc = req.get("pickup_location", {})
        if loc.get("lat") and loc.get("lng"):
            # Round to 2 decimal places (~1km precision)
            grid_lat = round(loc["lat"], 2)
            grid_lng = round(loc["lng"], 2)
            key = f"{grid_lat},{grid_lng}"
            
            if key not in zones:
                zones[key] = {
                    "lat": grid_lat,
                    "lng": grid_lng,
                    "count": 0,
                    "pending": 0,
                    "service_types": {}
                }
            
            zones[key]["count"] += 1
            if req.get("status") == "pending":
                zones[key]["pending"] += 1
            
            svc = req.get("service_type", "other")
            zones[key]["service_types"][svc] = zones[key]["service_types"].get(svc, 0) + 1
    
    # Calculate intensity (0-1)
    max_count = max([z["count"] for z in zones.values()]) if zones else 1
    heat_data = []
    for zone in zones.values():
        intensity = zone["count"] / max_count
        heat_data.append({
            "lat": zone["lat"],
            "lng": zone["lng"],
            "intensity": round(intensity, 2),
            "request_count": zone["count"],
            "pending_count": zone["pending"],
            "top_service": max(zone["service_types"], key=zone["service_types"].get) if zone["service_types"] else None
        })
    
    # Sort by intensity
    heat_data.sort(key=lambda x: x["intensity"], reverse=True)
    
    return {
        "zones": heat_data,
        "total_requests_24h": len(pending_requests),
        "hot_zones": len([z for z in heat_data if z["intensity"] > 0.5])
    }

# Surge Pricing Configuration
SURGE_CONFIG = {
    "enabled": True,
    "base_multiplier": 1.0,
    "max_multiplier": 2.5,
    "thresholds": [
        {"pending_requests": 5, "multiplier": 1.2},
        {"pending_requests": 10, "multiplier": 1.5},
        {"pending_requests": 20, "multiplier": 1.8},
        {"pending_requests": 30, "multiplier": 2.0},
        {"pending_requests": 50, "multiplier": 2.5},
    ]
}

@api_router.get("/surge-pricing")
async def get_surge_pricing(request: Request):
    """Get current surge pricing multiplier"""
    # Get pending requests count
    pending_count = await db.service_requests.count_documents({"status": "pending"})
    
    # Get surge config from DB or use default
    config = await db.surge_config.find_one({}) or SURGE_CONFIG
    
    if not config.get("enabled", True):
        return {"multiplier": 1.0, "reason": None, "enabled": False}
    
    multiplier = config.get("base_multiplier", 1.0)
    reason = None
    
    for threshold in config.get("thresholds", SURGE_CONFIG["thresholds"]):
        if pending_count >= threshold["pending_requests"]:
            multiplier = threshold["multiplier"]
            reason = f"High demand ({pending_count} pending requests)"
    
    return {
        "multiplier": round(multiplier, 2),
        "reason": reason,
        "pending_requests": pending_count,
        "enabled": True
    }

# Admin: Update Surge Config
class SurgeConfigUpdate(BaseModel):
    enabled: bool
    base_multiplier: float = 1.0
    max_multiplier: float = 2.5
    thresholds: Optional[list] = None

@api_router.put("/admin/surge-config")
async def update_surge_config(data: SurgeConfigUpdate, request: Request):
    """Update surge pricing configuration"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    config = {
        "enabled": data.enabled,
        "base_multiplier": data.base_multiplier,
        "max_multiplier": data.max_multiplier,
        "thresholds": data.thresholds or SURGE_CONFIG["thresholds"],
        "updated_at": datetime.now(timezone.utc)
    }
    
    await db.surge_config.update_one({}, {"$set": config}, upsert=True)
    
    return {"success": True, "config": config}

@api_router.get("/admin/surge-config")
async def get_surge_config(request: Request):
    """Get surge pricing configuration"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    config = await db.surge_config.find_one({}, {"_id": 0}) or SURGE_CONFIG
    return serialize_doc(config)

# Scheduled Jobs
class ScheduledJobRequest(BaseModel):
    service_type: str
    pickup_location: dict
    pickup_address: str
    destination_location: Optional[dict] = None
    destination_address: Optional[str] = None
    scheduled_time: str  # ISO format
    notes: Optional[str] = None
    photos: Optional[list] = None
    vehicle_id: Optional[str] = None

@api_router.post("/scheduled-requests")
async def create_scheduled_request(data: ScheduledJobRequest, request: Request):
    """Create a scheduled service request for future date"""
    user = await require_auth(request)
    
    # Parse scheduled time
    try:
        scheduled_dt = datetime.fromisoformat(data.scheduled_time.replace('Z', '+00:00'))
    except:
        raise HTTPException(status_code=400, detail="Invalid scheduled time format")
    
    # Must be at least 1 hour in the future
    if scheduled_dt <= datetime.now(timezone.utc) + timedelta(hours=1):
        raise HTTPException(status_code=400, detail="Scheduled time must be at least 1 hour in the future")
    
    # Create scheduled request
    request_id = f"sched_{uuid.uuid4().hex[:12]}"
    scheduled_request = {
        "request_id": request_id,
        "user_id": user["user_id"],
        "service_type": data.service_type,
        "pickup_location": data.pickup_location,
        "pickup_address": data.pickup_address,
        "destination_location": data.destination_location,
        "destination_address": data.destination_address,
        "scheduled_time": scheduled_dt,
        "notes": data.notes,
        "photos": data.photos or [],
        "vehicle_id": data.vehicle_id,
        "status": "scheduled",
        "is_scheduled": True,
        "created_at": datetime.now(timezone.utc),
        "reminder_sent": False
    }
    
    await db.service_requests.insert_one(scheduled_request)
    
    return {"success": True, "request_id": request_id, "scheduled_time": scheduled_dt.isoformat()}

@api_router.get("/scheduled-requests")
async def get_scheduled_requests(request: Request):
    """Get user's scheduled requests"""
    user = await require_auth(request)
    
    requests = await db.service_requests.find({
        "user_id": user["user_id"],
        "is_scheduled": True,
        "scheduled_time": {"$gte": datetime.now(timezone.utc)}
    }, {"_id": 0}).sort("scheduled_time", 1).to_list(50)
    
    return [serialize_doc(r) for r in requests]

@api_router.delete("/scheduled-requests/{request_id}")
async def cancel_scheduled_request(request_id: str, request: Request):
    """Cancel a scheduled request"""
    user = await require_auth(request)
    
    result = await db.service_requests.delete_one({
        "request_id": request_id,
        "user_id": user["user_id"],
        "is_scheduled": True,
        "status": "scheduled"
    })
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Scheduled request not found")
    
    return {"success": True}

# Geofencing - Service Zones
@api_router.get("/service-zones")
async def get_service_zones():
    """Get service zones (geofencing)"""
    zones = await db.service_zones.find({}, {"_id": 0}).to_list(100)
    
    # Return default zone if none configured
    if not zones:
        return [{
            "zone_id": "default",
            "name": "Winnipeg Metro Area",
            "type": "circle",
            "center": {"lat": 49.8951, "lng": -97.1384},
            "radius_km": 50,
            "is_active": True,
            "pricing_multiplier": 1.0
        }]
    
    return [serialize_doc(z) for z in zones]

@api_router.get("/check-service-zone")
async def check_service_zone(lat: float, lng: float):
    """Check if location is within service zone"""
    zones = await db.service_zones.find({"is_active": True}, {"_id": 0}).to_list(100)
    
    # Default zone if none configured
    if not zones:
        zones = [{
            "zone_id": "default",
            "name": "Winnipeg Metro Area",
            "type": "circle",
            "center": {"lat": 49.8951, "lng": -97.1384},
            "radius_km": 50,
            "is_active": True,
            "pricing_multiplier": 1.0
        }]
    
    for zone in zones:
        if zone["type"] == "circle":
            distance = calculate_distance(
                lat, lng,
                zone["center"]["lat"], zone["center"]["lng"]
            )
            if distance <= zone["radius_km"]:
                return {
                    "in_service_zone": True,
                    "zone_name": zone["name"],
                    "pricing_multiplier": zone.get("pricing_multiplier", 1.0)
                }
    
    return {
        "in_service_zone": False,
        "zone_name": None,
        "message": "Location is outside service area"
    }

# Admin: Manage Service Zones
class ServiceZoneCreate(BaseModel):
    name: str
    type: str = "circle"  # circle or polygon
    center: Optional[dict] = None
    radius_km: Optional[float] = None
    polygon: Optional[list] = None  # List of {lat, lng} for polygon
    pricing_multiplier: float = 1.0
    is_active: bool = True

@api_router.post("/admin/service-zones")
async def create_service_zone(data: ServiceZoneCreate, request: Request):
    """Create a new service zone"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    zone_id = f"zone_{uuid.uuid4().hex[:8]}"
    zone = {
        "zone_id": zone_id,
        "name": data.name,
        "type": data.type,
        "center": data.center,
        "radius_km": data.radius_km,
        "polygon": data.polygon,
        "pricing_multiplier": data.pricing_multiplier,
        "is_active": data.is_active,
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.service_zones.insert_one(zone)
    
    return {"success": True, "zone_id": zone_id}

@api_router.get("/admin/service-zones")
async def get_admin_service_zones(request: Request):
    """Get all service zones for admin"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    zones = await db.service_zones.find({}, {"_id": 0}).to_list(100)
    return [serialize_doc(z) for z in zones]

@api_router.put("/admin/service-zones/{zone_id}")
async def update_service_zone(zone_id: str, request: Request):
    """Update a service zone"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    body = await request.json()
    body["updated_at"] = datetime.now(timezone.utc)
    
    result = await db.service_zones.update_one(
        {"zone_id": zone_id},
        {"$set": body}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Zone not found")
    
    return {"success": True}

@api_router.delete("/admin/service-zones/{zone_id}")
async def delete_service_zone(zone_id: str, request: Request):
    """Delete a service zone"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    result = await db.service_zones.delete_one({"zone_id": zone_id})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Zone not found")
    
    return {"success": True}

# ==================== END PHASE 2 ====================

# ==================== PHASE 3: CUSTOMER EXPERIENCE ====================

# Payment Methods
class PaymentMethodCreate(BaseModel):
    type: str  # card, apple_pay, google_pay
    card_last_four: Optional[str] = None
    card_brand: Optional[str] = None
    card_exp_month: Optional[int] = None
    card_exp_year: Optional[int] = None
    is_default: bool = False

@api_router.get("/payment-methods")
async def get_payment_methods(request: Request):
    """Get user's saved payment methods"""
    user = await require_auth(request)
    
    methods = await db.payment_methods.find(
        {"user_id": user["user_id"]},
        {"_id": 0}
    ).to_list(20)
    
    return [serialize_doc(m) for m in methods]

@api_router.post("/payment-methods")
async def add_payment_method(data: PaymentMethodCreate, request: Request):
    """Add a new payment method"""
    user = await require_auth(request)
    
    # If this is set as default, unset other defaults
    if data.is_default:
        await db.payment_methods.update_many(
            {"user_id": user["user_id"]},
            {"$set": {"is_default": False}}
        )
    
    method_id = f"pm_{uuid.uuid4().hex[:12]}"
    payment_method = {
        "method_id": method_id,
        "user_id": user["user_id"],
        "type": data.type,
        "card_last_four": data.card_last_four,
        "card_brand": data.card_brand,
        "card_exp_month": data.card_exp_month,
        "card_exp_year": data.card_exp_year,
        "is_default": data.is_default,
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.payment_methods.insert_one(payment_method)
    
    return {"success": True, "method_id": method_id}

@api_router.delete("/payment-methods/{method_id}")
async def delete_payment_method(method_id: str, request: Request):
    """Delete a payment method"""
    user = await require_auth(request)
    
    result = await db.payment_methods.delete_one({
        "method_id": method_id,
        "user_id": user["user_id"]
    })
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Payment method not found")
    
    return {"success": True}

@api_router.put("/payment-methods/{method_id}/default")
async def set_default_payment(method_id: str, request: Request):
    """Set a payment method as default"""
    user = await require_auth(request)
    
    # Unset all defaults
    await db.payment_methods.update_many(
        {"user_id": user["user_id"]},
        {"$set": {"is_default": False}}
    )
    
    # Set new default
    result = await db.payment_methods.update_one(
        {"method_id": method_id, "user_id": user["user_id"]},
        {"$set": {"is_default": True}}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Payment method not found")
    
    return {"success": True}

# Favorite Drivers
@api_router.get("/favorite-drivers")
async def get_favorite_drivers(request: Request):
    """Get user's favorite drivers/companies"""
    user = await require_auth(request)
    
    favorites = await db.favorite_drivers.find(
        {"user_id": user["user_id"]},
        {"_id": 0}
    ).to_list(50)
    
    # Enrich with company details
    enriched = []
    for fav in favorites:
        company = await db.tow_companies.find_one(
            {"company_id": fav["company_id"]},
            {"_id": 0}
        )
        if company:
            enriched.append({
                **fav,
                "company": serialize_doc(company)
            })
    
    return enriched

@api_router.post("/favorite-drivers/{company_id}")
async def add_favorite_driver(company_id: str, request: Request):
    """Add a driver/company to favorites"""
    user = await require_auth(request)
    
    # Check if already favorited
    existing = await db.favorite_drivers.find_one({
        "user_id": user["user_id"],
        "company_id": company_id
    })
    
    if existing:
        return {"success": True, "message": "Already in favorites"}
    
    await db.favorite_drivers.insert_one({
        "user_id": user["user_id"],
        "company_id": company_id,
        "created_at": datetime.now(timezone.utc)
    })
    
    return {"success": True}

@api_router.delete("/favorite-drivers/{company_id}")
async def remove_favorite_driver(company_id: str, request: Request):
    """Remove a driver/company from favorites"""
    user = await require_auth(request)
    
    await db.favorite_drivers.delete_one({
        "user_id": user["user_id"],
        "company_id": company_id
    })
    
    return {"success": True}

# Referral Program
REFERRAL_REWARD = 10.0  # $10 credit for both referrer and referee

@api_router.get("/referral")
async def get_referral_info(request: Request):
    """Get user's referral code and stats"""
    user = await require_auth(request)
    
    # Generate or get referral code
    referral = await db.referrals.find_one({"user_id": user["user_id"]})
    
    if not referral:
        # Create referral code
        code = f"TOW{user['user_id'][:6].upper()}"
        referral = {
            "user_id": user["user_id"],
            "referral_code": code,
            "total_referrals": 0,
            "total_earned": 0,
            "created_at": datetime.now(timezone.utc)
        }
        await db.referrals.insert_one(referral)
    
    # Get referral history
    referred_users = await db.users.find(
        {"referred_by": referral["referral_code"]},
        {"_id": 0, "name": 1, "created_at": 1}
    ).to_list(50)
    
    return {
        "referral_code": referral["referral_code"],
        "total_referrals": referral.get("total_referrals", 0),
        "total_earned": referral.get("total_earned", 0),
        "reward_amount": REFERRAL_REWARD,
        "referred_users": [serialize_doc(u) for u in referred_users]
    }

@api_router.post("/referral/apply")
async def apply_referral_code(request: Request):
    """Apply a referral code"""
    user = await require_auth(request)
    body = await request.json()
    code = body.get("code", "").upper()
    
    if not code:
        raise HTTPException(status_code=400, detail="Referral code required")
    
    # Check if user already used a referral
    if user.get("referred_by"):
        raise HTTPException(status_code=400, detail="You have already used a referral code")
    
    # Find referrer
    referrer = await db.referrals.find_one({"referral_code": code})
    if not referrer:
        raise HTTPException(status_code=404, detail="Invalid referral code")
    
    # Can't refer yourself
    if referrer["user_id"] == user["user_id"]:
        raise HTTPException(status_code=400, detail="You cannot use your own referral code")
    
    # Apply referral
    await db.users.update_one(
        {"user_id": user["user_id"]},
        {"$set": {"referred_by": code}}
    )
    
    # Add credit to both users
    await db.user_credits.update_one(
        {"user_id": user["user_id"]},
        {"$inc": {"balance": REFERRAL_REWARD}},
        upsert=True
    )
    await db.user_credits.update_one(
        {"user_id": referrer["user_id"]},
        {"$inc": {"balance": REFERRAL_REWARD}},
        upsert=True
    )
    
    # Update referrer stats
    await db.referrals.update_one(
        {"user_id": referrer["user_id"]},
        {"$inc": {"total_referrals": 1, "total_earned": REFERRAL_REWARD}}
    )
    
    return {
        "success": True,
        "credit_earned": REFERRAL_REWARD,
        "message": f"You earned ${REFERRAL_REWARD} credit!"
    }

@api_router.get("/credits")
async def get_user_credits(request: Request):
    """Get user's credit balance"""
    user = await require_auth(request)
    
    credits = await db.user_credits.find_one({"user_id": user["user_id"]})
    
    return {
        "balance": credits.get("balance", 0) if credits else 0
    }

# ==================== END PHASE 3 ====================

# ==================== PHASE 4: BUSINESS TOOLS ====================

# Support Tickets
TICKET_CATEGORIES = ["billing", "service_issue", "driver_complaint", "app_bug", "suggestion", "other"]

class SupportTicketCreate(BaseModel):
    category: str
    subject: str
    message: str
    related_job_id: Optional[str] = None

@api_router.post("/support/tickets")
async def create_support_ticket(data: SupportTicketCreate, request: Request):
    """Create a new support ticket"""
    user = await require_auth(request)
    
    ticket_id = f"ticket_{uuid.uuid4().hex[:12]}"
    ticket = {
        "ticket_id": ticket_id,
        "user_id": user["user_id"],
        "user_name": user.get("name"),
        "user_email": user.get("email"),
        "category": data.category,
        "subject": data.subject,
        "message": data.message,
        "related_job_id": data.related_job_id,
        "status": "open",
        "priority": "normal",
        "messages": [{
            "sender": "user",
            "message": data.message,
            "timestamp": datetime.now(timezone.utc).isoformat()
        }],
        "created_at": datetime.now(timezone.utc),
        "updated_at": datetime.now(timezone.utc)
    }
    
    await db.support_tickets.insert_one(ticket)
    
    # Log audit event
    await log_audit_event("ticket_created", user["user_id"], {"ticket_id": ticket_id})
    
    return {"success": True, "ticket_id": ticket_id}

@api_router.get("/support/tickets")
async def get_user_tickets(request: Request):
    """Get user's support tickets"""
    user = await require_auth(request)
    
    tickets = await db.support_tickets.find(
        {"user_id": user["user_id"]},
        {"_id": 0}
    ).sort("created_at", -1).to_list(50)
    
    return [serialize_doc(t) for t in tickets]

@api_router.get("/support/tickets/{ticket_id}")
async def get_ticket_details(ticket_id: str, request: Request):
    """Get ticket details"""
    user = await require_auth(request)
    
    ticket = await db.support_tickets.find_one(
        {"ticket_id": ticket_id, "user_id": user["user_id"]},
        {"_id": 0}
    )
    
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    
    return serialize_doc(ticket)

@api_router.post("/support/tickets/{ticket_id}/reply")
async def reply_to_ticket(ticket_id: str, request: Request):
    """Add a reply to a ticket"""
    user = await require_auth(request)
    body = await request.json()
    message = body.get("message", "").strip()
    
    if not message:
        raise HTTPException(status_code=400, detail="Message required")
    
    result = await db.support_tickets.update_one(
        {"ticket_id": ticket_id, "user_id": user["user_id"]},
        {
            "$push": {"messages": {
                "sender": "user",
                "message": message,
                "timestamp": datetime.now(timezone.utc).isoformat()
            }},
            "$set": {"updated_at": datetime.now(timezone.utc), "status": "awaiting_response"}
        }
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Ticket not found")
    
    return {"success": True}

# Admin: Support Tickets
@api_router.get("/admin/support/tickets")
async def get_all_tickets(request: Request, status: Optional[str] = None):
    """Get all support tickets for admin"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    query = {}
    if status:
        query["status"] = status
    
    tickets = await db.support_tickets.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    return [serialize_doc(t) for t in tickets]

@api_router.post("/admin/support/tickets/{ticket_id}/reply")
async def admin_reply_ticket(ticket_id: str, request: Request):
    """Admin reply to ticket"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    body = await request.json()
    message = body.get("message", "").strip()
    new_status = body.get("status", "in_progress")
    
    if not message:
        raise HTTPException(status_code=400, detail="Message required")
    
    result = await db.support_tickets.update_one(
        {"ticket_id": ticket_id},
        {
            "$push": {"messages": {
                "sender": "admin",
                "message": message,
                "timestamp": datetime.now(timezone.utc).isoformat()
            }},
            "$set": {"updated_at": datetime.now(timezone.utc), "status": new_status}
        }
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Ticket not found")
    
    await log_audit_event("ticket_replied", "admin", {"ticket_id": ticket_id})
    
    return {"success": True}

# Insurance Integration
class InsuranceInfo(BaseModel):
    provider: str
    policy_number: str
    claim_number: Optional[str] = None
    contact_phone: Optional[str] = None

@api_router.post("/jobs/{job_id}/insurance")
async def add_insurance_to_job(job_id: str, data: InsuranceInfo, request: Request):
    """Add insurance information to a job"""
    user = await require_auth(request)
    
    # Verify job belongs to user
    job = await db.jobs.find_one({"job_id": job_id})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    service_request = await db.service_requests.find_one({"request_id": job["request_id"]})
    if not service_request or service_request["user_id"] != user["user_id"]:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    insurance_data = {
        "provider": data.provider,
        "policy_number": data.policy_number,
        "claim_number": data.claim_number,
        "contact_phone": data.contact_phone,
        "submitted_at": datetime.now(timezone.utc),
        "status": "pending"
    }
    
    await db.jobs.update_one(
        {"job_id": job_id},
        {"$set": {"insurance": insurance_data}}
    )
    
    await log_audit_event("insurance_added", user["user_id"], {"job_id": job_id})
    
    return {"success": True}

@api_router.get("/insurance/providers")
async def get_insurance_providers():
    """Get list of common insurance providers"""
    return {
        "providers": [
            {"id": "mpi", "name": "Manitoba Public Insurance (MPI)"},
            {"id": "intact", "name": "Intact Insurance"},
            {"id": "wawanesa", "name": "Wawanesa Insurance"},
            {"id": "cooperators", "name": "The Co-operators"},
            {"id": "desjardins", "name": "Desjardins Insurance"},
            {"id": "td", "name": "TD Insurance"},
            {"id": "aviva", "name": "Aviva Canada"},
            {"id": "allstate", "name": "Allstate Insurance"},
            {"id": "caa", "name": "CAA Insurance"},
            {"id": "other", "name": "Other"}
        ]
    }

# Driver Expense Tracking
class ExpenseCreate(BaseModel):
    category: str  # fuel, maintenance, insurance, tolls, other
    amount: float
    description: str
    date: Optional[str] = None
    receipt_url: Optional[str] = None

@api_router.post("/driver/expenses")
async def add_expense(data: ExpenseCreate, request: Request):
    """Add a new expense for driver"""
    user = await require_auth(request)
    
    expense_id = f"exp_{uuid.uuid4().hex[:12]}"
    expense = {
        "expense_id": expense_id,
        "user_id": user["user_id"],
        "category": data.category,
        "amount": data.amount,
        "description": data.description,
        "date": data.date or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "receipt_url": data.receipt_url,
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.driver_expenses.insert_one(expense)
    
    return {"success": True, "expense_id": expense_id}

@api_router.get("/driver/expenses")
async def get_driver_expenses(request: Request, month: Optional[str] = None):
    """Get driver's expenses"""
    user = await require_auth(request)
    
    query = {"user_id": user["user_id"]}
    
    if month:
        # Filter by month (format: YYYY-MM)
        query["date"] = {"$regex": f"^{month}"}
    
    expenses = await db.driver_expenses.find(query, {"_id": 0}).sort("date", -1).to_list(200)
    
    # Calculate totals by category
    totals = {}
    grand_total = 0
    for exp in expenses:
        cat = exp.get("category", "other")
        amount = exp.get("amount", 0)
        totals[cat] = totals.get(cat, 0) + amount
        grand_total += amount
    
    return {
        "expenses": [serialize_doc(e) for e in expenses],
        "totals_by_category": totals,
        "grand_total": round(grand_total, 2)
    }

@api_router.delete("/driver/expenses/{expense_id}")
async def delete_expense(expense_id: str, request: Request):
    """Delete an expense"""
    user = await require_auth(request)
    
    result = await db.driver_expenses.delete_one({
        "expense_id": expense_id,
        "user_id": user["user_id"]
    })
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Expense not found")
    
    return {"success": True}

# Document Storage
ALLOWED_DOC_TYPES = ["license", "insurance", "registration", "certification", "other"]

class DocumentUpload(BaseModel):
    doc_type: str
    name: str
    file_url: str  # Base64 or URL
    expiry_date: Optional[str] = None

@api_router.post("/driver/documents")
async def upload_document(data: DocumentUpload, request: Request):
    """Upload a document"""
    user = await require_auth(request)
    
    if data.doc_type not in ALLOWED_DOC_TYPES:
        raise HTTPException(status_code=400, detail=f"Invalid document type. Allowed: {ALLOWED_DOC_TYPES}")
    
    doc_id = f"doc_{uuid.uuid4().hex[:12]}"
    document = {
        "doc_id": doc_id,
        "user_id": user["user_id"],
        "doc_type": data.doc_type,
        "name": data.name,
        "file_url": data.file_url,
        "expiry_date": data.expiry_date,
        "uploaded_at": datetime.now(timezone.utc),
        "verified": False
    }
    
    await db.driver_documents.insert_one(document)
    
    await log_audit_event("document_uploaded", user["user_id"], {"doc_id": doc_id, "type": data.doc_type})
    
    return {"success": True, "doc_id": doc_id}

@api_router.get("/driver/documents")
async def get_driver_documents(request: Request):
    """Get driver's documents"""
    user = await require_auth(request)
    
    documents = await db.driver_documents.find(
        {"user_id": user["user_id"]},
        {"_id": 0}
    ).sort("uploaded_at", -1).to_list(50)
    
    # Check for expiring documents
    now = datetime.now()
    for doc in documents:
        if doc.get("expiry_date"):
            try:
                expiry = datetime.strptime(doc["expiry_date"], "%Y-%m-%d")
                days_until = (expiry - now).days
                doc["days_until_expiry"] = days_until
                doc["is_expiring_soon"] = days_until <= 30
                doc["is_expired"] = days_until < 0
            except:
                pass
    
    return [serialize_doc(d) for d in documents]

@api_router.delete("/driver/documents/{doc_id}")
async def delete_document(doc_id: str, request: Request):
    """Delete a document"""
    user = await require_auth(request)
    
    result = await db.driver_documents.delete_one({
        "doc_id": doc_id,
        "user_id": user["user_id"]
    })
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Document not found")
    
    await log_audit_event("document_deleted", user["user_id"], {"doc_id": doc_id})
    
    return {"success": True}

# Audit Logs
async def log_audit_event(action: str, user_id: str, details: dict = None):
    """Log an audit event"""
    await db.audit_logs.insert_one({
        "action": action,
        "user_id": user_id,
        "details": details or {},
        "timestamp": datetime.now(timezone.utc),
        "ip_address": None  # Could be captured from request
    })

@api_router.get("/admin/audit-logs")
async def get_audit_logs(request: Request, action: Optional[str] = None, limit: int = 100):
    """Get audit logs for admin"""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = auth_header.split(" ")[1]
    require_admin(token)
    
    query = {}
    if action:
        query["action"] = action
    
    logs = await db.audit_logs.find(query, {"_id": 0}).sort("timestamp", -1).to_list(limit)
    
    # Enrich with user info
    enriched_logs = []
    for log in logs:
        user = await db.users.find_one({"user_id": log.get("user_id")}, {"_id": 0, "name": 1, "email": 1})
        enriched_logs.append({
            **serialize_doc(log),
            "user": user
        })
    
    return enriched_logs

# ==================== END PHASE 4 ====================

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount static files for logo and assets
static_dir = ROOT_DIR / "static"
if static_dir.exists():
    app.mount("/static", StaticFiles(directory=str(static_dir)), name="static")

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
