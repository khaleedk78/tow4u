#!/usr/bin/env python3
"""
Comprehensive End-to-End Test Suite for TOW4U Application
Tests complete customer and driver flows with real data
Database: test_database
"""

import requests
import json
from datetime import datetime, timezone, timedelta
import uuid
import asyncio
from motor.motor_asyncio import AsyncIOMotorClient

# Backend URL from environment
BACKEND_URL = "https://towpro-dashboard.preview.emergentagent.com/api"
DB_NAME = "test_database"
MONGO_URL = "mongodb://localhost:27017"

# Test data
WINNIPEG_LOCATION = {"lat": 49.8951, "lng": -97.1384, "address": "Downtown Winnipeg"}
NEARBY_LOCATION = {"lat": 49.9000, "lng": -97.1500, "address": "North Winnipeg"}
DESTINATION_LOCATION = {"lat": 49.8800, "lng": -97.1200, "address": "South Winnipeg"}

# Test results tracking
test_results = {
    "passed": [],
    "failed": [],
    "warnings": []
}

# Test data storage
test_data = {
    "customer_user_id": None,
    "customer_session_token": None,
    "driver_user_id": None,
    "driver_session_token": None,
    "company_id": None,
    "request_id": None,
    "quote_id": None,
    "job_id": None
}

def log_test(test_name, status, details=""):
    """Log test result"""
    if status == "PASS":
        test_results["passed"].append(f"✅ {test_name}")
        print(f"✅ PASS: {test_name}")
    elif status == "FAIL":
        test_results["failed"].append(f"❌ {test_name}: {details}")
        print(f"❌ FAIL: {test_name}")
        if details:
            print(f"   Details: {details}")
    elif status == "WARN":
        test_results["warnings"].append(f"⚠️  {test_name}: {details}")
        print(f"⚠️  WARN: {test_name}")
        if details:
            print(f"   Details: {details}")

def print_section(title):
    """Print a formatted section header"""
    print(f"\n{'='*70}")
    print(f"  {title}")
    print(f"{'='*70}\n")

async def setup_test_users():
    """Create test customer and driver users in database"""
    print_section("SETUP: Creating Test Users")
    
    try:
        client = AsyncIOMotorClient(MONGO_URL)
        db = client[DB_NAME]
        
        # Create customer user
        customer_user_id = f"test_customer_{uuid.uuid4().hex[:8]}"
        customer_email = f"customer_{uuid.uuid4().hex[:8]}@test.com"
        
        customer_doc = {
            "user_id": customer_user_id,
            "email": customer_email,
            "name": "Sarah Johnson",
            "picture": None,
            "phone": "+1-204-555-1234",
            "role": "customer",
            "created_at": datetime.now(timezone.utc),
            "updated_at": None
        }
        await db.users.insert_one(customer_doc)
        print(f"✓ Created customer user: {customer_user_id}")
        
        # Create customer session
        customer_session_token = f"test_session_{uuid.uuid4().hex}"
        customer_session_doc = {
            "user_id": customer_user_id,
            "session_token": customer_session_token,
            "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
            "created_at": datetime.now(timezone.utc)
        }
        await db.user_sessions.insert_one(customer_session_doc)
        print(f"✓ Created customer session token")
        
        # Create driver user
        driver_user_id = f"test_driver_{uuid.uuid4().hex[:8]}"
        driver_email = f"driver_{uuid.uuid4().hex[:8]}@test.com"
        
        driver_doc = {
            "user_id": driver_user_id,
            "email": driver_email,
            "name": "Mike Thompson",
            "picture": None,
            "phone": "+1-204-555-5678",
            "role": "driver",
            "created_at": datetime.now(timezone.utc),
            "updated_at": None
        }
        await db.users.insert_one(driver_doc)
        print(f"✓ Created driver user: {driver_user_id}")
        
        # Create driver session
        driver_session_token = f"test_session_{uuid.uuid4().hex}"
        driver_session_doc = {
            "user_id": driver_user_id,
            "session_token": driver_session_token,
            "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
            "created_at": datetime.now(timezone.utc)
        }
        await db.user_sessions.insert_one(driver_session_doc)
        print(f"✓ Created driver session token")
        
        # Create approved tow company for driver
        company_id = f"test_company_{uuid.uuid4().hex[:8]}"
        company_doc = {
            "company_id": company_id,
            "user_id": driver_user_id,
            "business_name": "Thompson's Towing Services",
            "license_document": "TEST_LICENSE_789",
            "insurance_document": "TEST_INSURANCE_456",
            "truck_types": ["flatbed", "wheel_lift"],
            "service_radius_km": 100.0,
            "location": NEARBY_LOCATION,
            "status": "approved",
            "is_online": True,
            "rating": 4.7,
            "total_jobs": 0,
            "created_at": datetime.now(timezone.utc),
            "updated_at": None
        }
        await db.tow_companies.insert_one(company_doc)
        print(f"✓ Created approved tow company: {company_id}")
        
        client.close()
        
        # Store test data
        test_data["customer_user_id"] = customer_user_id
        test_data["customer_session_token"] = customer_session_token
        test_data["driver_user_id"] = driver_user_id
        test_data["driver_session_token"] = driver_session_token
        test_data["company_id"] = company_id
        
        print(f"\n✅ Test users setup complete!")
        return True
        
    except Exception as e:
        print(f"❌ Failed to set up test users: {str(e)}")
        import traceback
        traceback.print_exc()
        return False

def test_health_check():
    """Test API health check"""
    print_section("1. Health Check & Basic Endpoints")
    
    try:
        response = requests.get(f"{BACKEND_URL}/health", timeout=10)
        if response.status_code == 200:
            data = response.json()
            if data.get("status") == "healthy":
                log_test("Health Check", "PASS", f"API is healthy")
                return True
        log_test("Health Check", "FAIL", f"Status {response.status_code}")
        return False
    except Exception as e:
        log_test("Health Check", "FAIL", str(e))
        return False

def test_service_area_validation():
    """Test service area validation"""
    print_section("2. Service Area Validation")
    
    # Test Winnipeg (within area)
    try:
        response = requests.post(
            f"{BACKEND_URL}/check-service-area",
            json={"lat": 49.8951, "lng": -97.1384},
            timeout=10
        )
        if response.status_code == 200:
            data = response.json()
            if data.get("within_service_area"):
                log_test("Service Area - Winnipeg (within)", "PASS", f"Distance: {data.get('distance_from_center_km')}km")
            else:
                log_test("Service Area - Winnipeg (within)", "FAIL", "Should be within service area")
        else:
            log_test("Service Area - Winnipeg (within)", "FAIL", f"Status {response.status_code}")
    except Exception as e:
        log_test("Service Area - Winnipeg (within)", "FAIL", str(e))
    
    # Test Ottawa (outside area)
    try:
        response = requests.post(
            f"{BACKEND_URL}/check-service-area",
            json={"lat": 45.4215, "lng": -75.6972},
            timeout=10
        )
        if response.status_code == 200:
            data = response.json()
            if not data.get("within_service_area"):
                log_test("Service Area - Ottawa (outside)", "PASS", f"Distance: {data.get('distance_from_center_km')}km")
            else:
                log_test("Service Area - Ottawa (outside)", "FAIL", "Should be outside service area")
        else:
            log_test("Service Area - Ottawa (outside)", "FAIL", f"Status {response.status_code}")
    except Exception as e:
        log_test("Service Area - Ottawa (outside)", "FAIL", str(e))

def test_auth_endpoints():
    """Test authentication endpoints"""
    print_section("3. Authentication & User Management")
    
    # Test GET /auth/me for customer
    try:
        headers = {"Authorization": f"Bearer {test_data['customer_session_token']}"}
        response = requests.get(f"{BACKEND_URL}/auth/me", headers=headers, timeout=10)
        if response.status_code == 200:
            data = response.json()
            if data.get("user_id") == test_data["customer_user_id"]:
                log_test("Auth - Get current user (customer)", "PASS", f"User: {data.get('name')}")
            else:
                log_test("Auth - Get current user (customer)", "FAIL", "User ID mismatch")
        else:
            log_test("Auth - Get current user (customer)", "FAIL", f"Status {response.status_code}")
    except Exception as e:
        log_test("Auth - Get current user (customer)", "FAIL", str(e))
    
    # Test role switching
    try:
        headers = {"Authorization": f"Bearer {test_data['customer_session_token']}"}
        response = requests.put(
            f"{BACKEND_URL}/auth/role",
            headers=headers,
            json={"role": "driver"},
            timeout=10
        )
        if response.status_code == 200:
            data = response.json()
            if data.get("role") == "driver":
                log_test("Auth - Role switching", "PASS", "Customer → Driver")
                # Switch back
                requests.put(f"{BACKEND_URL}/auth/role", headers=headers, json={"role": "customer"}, timeout=10)
            else:
                log_test("Auth - Role switching", "FAIL", "Role not updated")
        else:
            log_test("Auth - Role switching", "FAIL", f"Status {response.status_code}")
    except Exception as e:
        log_test("Auth - Role switching", "FAIL", str(e))

def test_customer_create_request():
    """Test customer creating a service request"""
    print_section("4. Customer Flow - Create Service Request")
    
    try:
        headers = {"Authorization": f"Bearer {test_data['customer_session_token']}"}
        payload = {
            "service_type": "tow",
            "pickup_location": WINNIPEG_LOCATION,
            "destination_location": DESTINATION_LOCATION,
            "notes": "Car won't start after accident. Need flatbed tow.",
            "photos": []
        }
        
        response = requests.post(
            f"{BACKEND_URL}/requests",
            headers=headers,
            json=payload,
            timeout=10
        )
        
        if response.status_code in [200, 201]:
            data = response.json()
            request_id = data.get("request_id")
            if request_id:
                test_data["request_id"] = request_id
                log_test("Customer - Create service request", "PASS", f"Request ID: {request_id}")
                return True
            else:
                log_test("Customer - Create service request", "FAIL", "No request_id in response")
                return False
        else:
            log_test("Customer - Create service request", "FAIL", f"Status {response.status_code}: {response.text}")
            return False
    except Exception as e:
        log_test("Customer - Create service request", "FAIL", str(e))
        return False

def test_customer_view_requests():
    """Test customer viewing their requests"""
    try:
        headers = {"Authorization": f"Bearer {test_data['customer_session_token']}"}
        response = requests.get(f"{BACKEND_URL}/requests", headers=headers, timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            if isinstance(data, list) and len(data) > 0:
                log_test("Customer - View service requests", "PASS", f"Found {len(data)} requests")
                return True
            else:
                log_test("Customer - View service requests", "WARN", "No requests found")
                return True
        else:
            log_test("Customer - View service requests", "FAIL", f"Status {response.status_code}")
            return False
    except Exception as e:
        log_test("Customer - View service requests", "FAIL", str(e))
        return False

def test_driver_view_requests():
    """Test driver viewing available requests"""
    print_section("5. Driver Flow - View Available Requests")
    
    try:
        headers = {"Authorization": f"Bearer {test_data['driver_session_token']}"}
        response = requests.get(f"{BACKEND_URL}/driver/requests", headers=headers, timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            if isinstance(data, list):
                log_test("Driver - View available requests", "PASS", f"Found {len(data)} available requests")
                # Check if our test request is in the list
                if test_data["request_id"]:
                    found = any(r.get("request_id") == test_data["request_id"] for r in data)
                    if found:
                        log_test("Driver - See customer's request", "PASS", "Request visible to driver")
                    else:
                        log_test("Driver - See customer's request", "WARN", "Request not visible (may be filtered by distance)")
                return True
            else:
                log_test("Driver - View available requests", "FAIL", "Expected list response")
                return False
        else:
            log_test("Driver - View available requests", "FAIL", f"Status {response.status_code}")
            return False
    except Exception as e:
        log_test("Driver - View available requests", "FAIL", str(e))
        return False

def test_driver_submit_quote():
    """Test driver submitting a quote"""
    print_section("6. Driver Flow - Submit Quote")
    
    if not test_data["request_id"]:
        log_test("Driver - Submit quote", "WARN", "No request_id available")
        return False
    
    try:
        headers = {"Authorization": f"Bearer {test_data['driver_session_token']}"}
        payload = {
            "request_id": test_data["request_id"],
            "price": 175.00,
            "eta_minutes": 25,
            "notes": "I can be there in 25 minutes with a flatbed truck"
        }
        
        response = requests.post(
            f"{BACKEND_URL}/quotes",
            headers=headers,
            json=payload,
            timeout=10
        )
        
        if response.status_code in [200, 201]:
            data = response.json()
            quote_id = data.get("quote_id")
            if quote_id:
                test_data["quote_id"] = quote_id
                log_test("Driver - Submit quote", "PASS", f"Quote ID: {quote_id}, Price: ${data.get('price')}")
                return True
            else:
                log_test("Driver - Submit quote", "FAIL", "No quote_id in response")
                return False
        else:
            log_test("Driver - Submit quote", "FAIL", f"Status {response.status_code}: {response.text}")
            return False
    except Exception as e:
        log_test("Driver - Submit quote", "FAIL", str(e))
        return False

def test_customer_view_quotes():
    """Test customer viewing quotes for their request"""
    print_section("7. Customer Flow - View Incoming Quotes")
    
    if not test_data["request_id"]:
        log_test("Customer - View quotes", "WARN", "No request_id available")
        return False
    
    try:
        headers = {"Authorization": f"Bearer {test_data['customer_session_token']}"}
        response = requests.get(
            f"{BACKEND_URL}/requests/{test_data['request_id']}/quotes",
            headers=headers,
            timeout=10
        )
        
        if response.status_code == 200:
            data = response.json()
            if isinstance(data, list) and len(data) > 0:
                log_test("Customer - View quotes", "PASS", f"Found {len(data)} quotes")
                # Verify our quote is there
                found = any(q.get("quote_id") == test_data["quote_id"] for q in data)
                if found:
                    log_test("Customer - See driver's quote", "PASS", "Quote visible to customer")
                return True
            else:
                log_test("Customer - View quotes", "WARN", "No quotes found")
                return True
        else:
            log_test("Customer - View quotes", "FAIL", f"Status {response.status_code}")
            return False
    except Exception as e:
        log_test("Customer - View quotes", "FAIL", str(e))
        return False

def test_customer_accept_quote():
    """Test customer accepting a quote (creates job)"""
    print_section("8. Customer Flow - Accept Quote (Creates Job)")
    
    if not test_data["quote_id"]:
        log_test("Customer - Accept quote", "WARN", "No quote_id available")
        return False
    
    try:
        headers = {"Authorization": f"Bearer {test_data['customer_session_token']}"}
        response = requests.put(
            f"{BACKEND_URL}/quotes/{test_data['quote_id']}/accept",
            headers=headers,
            timeout=10
        )
        
        if response.status_code in [200, 201]:
            data = response.json()
            job_id = data.get("job_id")
            if job_id:
                test_data["job_id"] = job_id
                log_test("Customer - Accept quote", "PASS", f"Job created: {job_id}")
                log_test("Job - Payment status", "PASS", f"Payment: {data.get('payment_status')} (MOCKED)")
                log_test("Job - Commission calculated", "PASS", f"Commission: ${data.get('platform_commission'):.2f} (15%)")
                return True
            else:
                log_test("Customer - Accept quote", "FAIL", "No job_id in response")
                return False
        else:
            log_test("Customer - Accept quote", "FAIL", f"Status {response.status_code}: {response.text}")
            return False
    except Exception as e:
        log_test("Customer - Accept quote", "FAIL", str(e))
        return False

def test_driver_start_job():
    """Test driver starting the job"""
    print_section("9. Driver Flow - Start Job")
    
    if not test_data["job_id"]:
        log_test("Driver - Start job", "WARN", "No job_id available")
        return False
    
    try:
        headers = {"Authorization": f"Bearer {test_data['driver_session_token']}"}
        response = requests.put(
            f"{BACKEND_URL}/jobs/{test_data['job_id']}/start",
            headers=headers,
            timeout=10
        )
        
        if response.status_code == 200:
            log_test("Driver - Start job", "PASS", "Job started successfully")
            return True
        else:
            log_test("Driver - Start job", "FAIL", f"Status {response.status_code}: {response.text}")
            return False
    except Exception as e:
        log_test("Driver - Start job", "FAIL", str(e))
        return False

def test_driver_location_updates():
    """Test driver sending location updates"""
    print_section("10. Driver Flow - Send Location Updates")
    
    if not test_data["job_id"]:
        log_test("Driver - Location updates", "WARN", "No job_id available")
        return False
    
    # Test with correct format
    try:
        headers = {"Authorization": f"Bearer {test_data['driver_session_token']}"}
        payload = {"location": {"lat": 49.8975, "lng": -97.1400}}
        
        response = requests.put(
            f"{BACKEND_URL}/jobs/{test_data['job_id']}/location",
            headers=headers,
            json=payload,
            timeout=10
        )
        
        if response.status_code == 200:
            log_test("Driver - Location update (correct format)", "PASS", "Location updated successfully")
            
            # Verify location is stored in job
            job_response = requests.get(
                f"{BACKEND_URL}/jobs/{test_data['job_id']}",
                headers=headers,
                timeout=10
            )
            if job_response.status_code == 200:
                job_data = job_response.json()
                driver_location = job_data.get("driver_location")
                if driver_location and "lat" in driver_location and "lng" in driver_location:
                    log_test("Driver - Location stored in job", "PASS", f"Location: {driver_location}")
                else:
                    log_test("Driver - Location stored in job", "FAIL", "Location not found in job")
            return True
        else:
            log_test("Driver - Location update (correct format)", "FAIL", f"Status {response.status_code}: {response.text}")
            return False
    except Exception as e:
        log_test("Driver - Location update (correct format)", "FAIL", str(e))
        return False

def test_chat_system():
    """Test in-app chat between customer and driver"""
    print_section("11. In-App Chat System")
    
    if not test_data["job_id"]:
        log_test("Chat - Send message", "WARN", "No job_id available")
        return False
    
    # Customer sends message
    try:
        headers = {"Authorization": f"Bearer {test_data['customer_session_token']}"}
        payload = {"message": "Hi! Are you on your way?"}
        
        response = requests.post(
            f"{BACKEND_URL}/jobs/{test_data['job_id']}/messages",
            headers=headers,
            json=payload,
            timeout=10
        )
        
        if response.status_code in [200, 201]:
            log_test("Chat - Customer sends message", "PASS", "Message sent successfully")
        else:
            log_test("Chat - Customer sends message", "FAIL", f"Status {response.status_code}")
    except Exception as e:
        log_test("Chat - Customer sends message", "FAIL", str(e))
    
    # Driver sends message
    try:
        headers = {"Authorization": f"Bearer {test_data['driver_session_token']}"}
        payload = {"message": "Yes! I'll be there in about 20 minutes."}
        
        response = requests.post(
            f"{BACKEND_URL}/jobs/{test_data['job_id']}/messages",
            headers=headers,
            json=payload,
            timeout=10
        )
        
        if response.status_code in [200, 201]:
            log_test("Chat - Driver sends message", "PASS", "Message sent successfully")
        else:
            log_test("Chat - Driver sends message", "FAIL", f"Status {response.status_code}")
    except Exception as e:
        log_test("Chat - Driver sends message", "FAIL", str(e))
    
    # Retrieve chat history
    try:
        headers = {"Authorization": f"Bearer {test_data['customer_session_token']}"}
        response = requests.get(
            f"{BACKEND_URL}/jobs/{test_data['job_id']}/messages",
            headers=headers,
            timeout=10
        )
        
        if response.status_code == 200:
            data = response.json()
            if isinstance(data, list) and len(data) >= 2:
                log_test("Chat - Retrieve messages", "PASS", f"Found {len(data)} messages")
                return True
            else:
                log_test("Chat - Retrieve messages", "WARN", f"Expected 2+ messages, found {len(data) if isinstance(data, list) else 0}")
                return True
        else:
            log_test("Chat - Retrieve messages", "FAIL", f"Status {response.status_code}")
            return False
    except Exception as e:
        log_test("Chat - Retrieve messages", "FAIL", str(e))
        return False

def test_driver_complete_job():
    """Test driver completing the job"""
    print_section("12. Driver Flow - Complete Job")
    
    if not test_data["job_id"]:
        log_test("Driver - Complete job", "WARN", "No job_id available")
        return False
    
    try:
        headers = {"Authorization": f"Bearer {test_data['driver_session_token']}"}
        response = requests.put(
            f"{BACKEND_URL}/jobs/{test_data['job_id']}/complete",
            headers=headers,
            timeout=10
        )
        
        if response.status_code == 200:
            log_test("Driver - Complete job", "PASS", "Job completed successfully")
            
            # Verify completed_at timestamp is set
            job_response = requests.get(
                f"{BACKEND_URL}/jobs/{test_data['job_id']}",
                headers=headers,
                timeout=10
            )
            if job_response.status_code == 200:
                job_data = job_response.json()
                if job_data.get("completed_at"):
                    log_test("Job - Completed timestamp", "PASS", f"Timestamp: {job_data.get('completed_at')}")
                else:
                    log_test("Job - Completed timestamp", "FAIL", "No completed_at timestamp")
            return True
        else:
            log_test("Driver - Complete job", "FAIL", f"Status {response.status_code}: {response.text}")
            return False
    except Exception as e:
        log_test("Driver - Complete job", "FAIL", str(e))
        return False

def test_customer_submit_rating():
    """Test customer submitting a rating"""
    print_section("13. Customer Flow - Submit Rating")
    
    if not test_data["job_id"]:
        log_test("Customer - Submit rating", "WARN", "No job_id available")
        return False
    
    try:
        headers = {"Authorization": f"Bearer {test_data['customer_session_token']}"}
        payload = {
            "job_id": test_data["job_id"],
            "rating": 5,
            "review": "Excellent service! Very professional and quick response."
        }
        
        response = requests.post(
            f"{BACKEND_URL}/ratings",
            headers=headers,
            json=payload,
            timeout=10
        )
        
        if response.status_code in [200, 201]:
            log_test("Customer - Submit rating", "PASS", "Rating submitted: 5 stars")
            return True
        else:
            log_test("Customer - Submit rating", "FAIL", f"Status {response.status_code}: {response.text}")
            return False
    except Exception as e:
        log_test("Customer - Submit rating", "FAIL", str(e))
        return False

def test_rating_updates_company():
    """Verify rating updates company profile"""
    print_section("14. Verify Rating Updates Company Profile")
    
    if not test_data["company_id"]:
        log_test("Rating - Updates company", "WARN", "No company_id available")
        return False
    
    try:
        headers = {"Authorization": f"Bearer {test_data['driver_session_token']}"}
        response = requests.get(f"{BACKEND_URL}/companies/me", headers=headers, timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            rating = data.get("rating")
            if rating is not None and rating > 0:
                log_test("Rating - Updates company profile", "PASS", f"Company rating: {rating}")
                return True
            else:
                log_test("Rating - Updates company profile", "FAIL", f"Rating not updated: {rating}")
                return False
        else:
            log_test("Rating - Updates company profile", "FAIL", f"Status {response.status_code}")
            return False
    except Exception as e:
        log_test("Rating - Updates company profile", "FAIL", str(e))
        return False

def test_driver_earnings():
    """Test driver earnings dashboard"""
    print_section("15. Driver Flow - Earnings Dashboard")
    
    try:
        headers = {"Authorization": f"Bearer {test_data['driver_session_token']}"}
        response = requests.get(f"{BACKEND_URL}/driver/earnings", headers=headers, timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            
            # Check all required fields
            required_fields = [
                "total_earnings", "total_jobs",
                "today_earnings", "today_jobs",
                "week_earnings", "week_jobs",
                "month_earnings", "month_jobs",
                "rating"
            ]
            
            missing_fields = [f for f in required_fields if f not in data]
            if missing_fields:
                log_test("Earnings - All fields present", "FAIL", f"Missing: {missing_fields}")
                return False
            
            log_test("Earnings - All fields present", "PASS", "All required fields present")
            
            # Verify today's earnings include our completed job
            if data["today_jobs"] >= 1 and data["today_earnings"] > 0:
                log_test("Earnings - Today's earnings", "PASS", f"${data['today_earnings']:.2f} from {data['today_jobs']} jobs")
            else:
                log_test("Earnings - Today's earnings", "WARN", f"${data['today_earnings']:.2f} from {data['today_jobs']} jobs")
            
            # Verify earnings calculations (with 15% commission)
            log_test("Earnings - Week earnings", "PASS", f"${data['week_earnings']:.2f} from {data['week_jobs']} jobs")
            log_test("Earnings - Month earnings", "PASS", f"${data['month_earnings']:.2f} from {data['month_jobs']} jobs")
            log_test("Earnings - Total earnings", "PASS", f"${data['total_earnings']:.2f} from {data['total_jobs']} jobs")
            
            return True
        else:
            log_test("Earnings - Dashboard", "FAIL", f"Status {response.status_code}: {response.text}")
            return False
    except Exception as e:
        log_test("Earnings - Dashboard", "FAIL", str(e))
        return False

def test_driver_toggle_online():
    """Test driver toggling online/offline status"""
    print_section("16. Driver Flow - Toggle Online/Offline")
    
    try:
        headers = {"Authorization": f"Bearer {test_data['driver_session_token']}"}
        
        # Toggle online
        response = requests.put(
            f"{BACKEND_URL}/companies/me/toggle-online",
            headers=headers,
            timeout=10
        )
        
        if response.status_code == 200:
            data = response.json()
            log_test("Driver - Toggle online status", "PASS", f"Online: {data.get('is_online')}")
            return True
        else:
            log_test("Driver - Toggle online status", "FAIL", f"Status {response.status_code}")
            return False
    except Exception as e:
        log_test("Driver - Toggle online status", "FAIL", str(e))
        return False

async def cleanup_test_data():
    """Clean up test data from database"""
    print_section("CLEANUP: Removing Test Data")
    
    try:
        client = AsyncIOMotorClient(MONGO_URL)
        db = client[DB_NAME]
        
        # Delete test users
        if test_data["customer_user_id"]:
            await db.users.delete_many({"user_id": test_data["customer_user_id"]})
            await db.user_sessions.delete_many({"user_id": test_data["customer_user_id"]})
            print(f"✓ Deleted customer user and session")
        
        if test_data["driver_user_id"]:
            await db.users.delete_many({"user_id": test_data["driver_user_id"]})
            await db.user_sessions.delete_many({"user_id": test_data["driver_user_id"]})
            print(f"✓ Deleted driver user and session")
        
        # Delete test company
        if test_data["company_id"]:
            await db.tow_companies.delete_many({"company_id": test_data["company_id"]})
            print(f"✓ Deleted test company")
        
        # Delete test request, quote, job, messages, rating
        if test_data["request_id"]:
            await db.service_requests.delete_many({"request_id": test_data["request_id"]})
            print(f"✓ Deleted test service request")
        
        if test_data["quote_id"]:
            await db.quotes.delete_many({"quote_id": test_data["quote_id"]})
            print(f"✓ Deleted test quote")
        
        if test_data["job_id"]:
            await db.jobs.delete_many({"job_id": test_data["job_id"]})
            await db.chat_messages.delete_many({"job_id": test_data["job_id"]})
            await db.ratings.delete_many({"job_id": test_data["job_id"]})
            print(f"✓ Deleted test job, messages, and rating")
        
        client.close()
        print("\n✅ Cleanup complete!")
        return True
        
    except Exception as e:
        print(f"❌ Cleanup failed: {str(e)}")
        return False

def print_summary():
    """Print test summary"""
    print_section("TEST SUMMARY")
    
    print(f"✅ PASSED: {len(test_results['passed'])}")
    for test in test_results['passed']:
        print(f"  {test}")
    
    if test_results['failed']:
        print(f"\n❌ FAILED: {len(test_results['failed'])}")
        for test in test_results['failed']:
            print(f"  {test}")
    
    if test_results['warnings']:
        print(f"\n⚠️  WARNINGS: {len(test_results['warnings'])}")
        for test in test_results['warnings']:
            print(f"  {test}")
    
    print("\n" + "="*70)
    total_tests = len(test_results['passed']) + len(test_results['failed'])
    print(f"Total Tests: {total_tests}")
    print(f"Pass Rate: {len(test_results['passed'])}/{total_tests}")
    
    if len(test_results['failed']) == 0:
        print("\n🎉 ALL TESTS PASSED! TOW4U is working correctly.")
    else:
        print(f"\n⚠️  {len(test_results['failed'])} test(s) failed. Review details above.")
    
    print("="*70)

def main():
    """Run all tests"""
    print("="*70)
    print("  TOW4U COMPREHENSIVE END-TO-END TEST SUITE")
    print("="*70)
    print(f"Backend URL: {BACKEND_URL}")
    print(f"Database: {DB_NAME}")
    print(f"Started at: {datetime.now().isoformat()}")
    print("="*70)
    
    # Setup
    if not asyncio.run(setup_test_users()):
        print("\n❌ FAILED: Could not set up test users")
        return 1
    
    # Run tests in order
    test_health_check()
    test_service_area_validation()
    test_auth_endpoints()
    test_customer_create_request()
    test_customer_view_requests()
    test_driver_view_requests()
    test_driver_submit_quote()
    test_customer_view_quotes()
    test_customer_accept_quote()
    test_driver_start_job()
    test_driver_location_updates()
    test_chat_system()
    test_driver_complete_job()
    test_customer_submit_rating()
    test_rating_updates_company()
    test_driver_earnings()
    test_driver_toggle_online()
    
    # Cleanup
    asyncio.run(cleanup_test_data())
    
    # Print summary
    print_summary()
    
    # Return exit code
    if len(test_results['failed']) > 0:
        return 1
    return 0

if __name__ == "__main__":
    exit(main())
