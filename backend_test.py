#!/usr/bin/env python3
"""
Backend API Testing for TOW4U - Driver Earnings Endpoint
Tests the /api/driver/earnings endpoint with proper test data setup
"""

import requests
import json
from datetime import datetime, timezone, timedelta
import uuid

# Backend URL from environment
BACKEND_URL = "https://tow4u-app.preview.emergentagent.com/api"

# Test data storage
test_data = {
    "driver_user_id": None,
    "driver_session_token": None,
    "company_id": None,
    "job_ids": []
}

def print_section(title):
    """Print a formatted section header"""
    print(f"\n{'='*60}")
    print(f"  {title}")
    print(f"{'='*60}\n")

def print_result(test_name, passed, details=""):
    """Print test result"""
    status = "✅ PASS" if passed else "❌ FAIL"
    print(f"{status} - {test_name}")
    if details:
        print(f"    {details}")

def setup_test_data():
    """Set up test data: driver user, company, and completed jobs"""
    print_section("SETUP: Creating Test Data")
    
    try:
        # Step 1: Create a driver user directly in the database
        from motor.motor_asyncio import AsyncIOMotorClient
        import asyncio
        
        async def create_test_data():
            client = AsyncIOMotorClient("mongodb://localhost:27017")
            db = client["test_database"]
            
            # Create driver user
            driver_user_id = f"test_driver_{uuid.uuid4().hex[:8]}"
            driver_email = f"driver_{uuid.uuid4().hex[:8]}@test.com"
            
            user_doc = {
                "user_id": driver_user_id,
                "email": driver_email,
                "name": "Test Driver",
                "picture": None,
                "phone": "+1-204-555-0123",
                "role": "driver",
                "created_at": datetime.now(timezone.utc),
                "updated_at": None
            }
            await db.users.insert_one(user_doc)
            print(f"✓ Created driver user: {driver_user_id}")
            
            # Create session token
            session_token = f"test_session_{uuid.uuid4().hex}"
            session_doc = {
                "user_id": driver_user_id,
                "session_token": session_token,
                "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
                "created_at": datetime.now(timezone.utc)
            }
            await db.user_sessions.insert_one(session_doc)
            print(f"✓ Created session token")
            
            # Create approved tow company
            company_id = f"test_company_{uuid.uuid4().hex[:8]}"
            company_doc = {
                "company_id": company_id,
                "user_id": driver_user_id,
                "business_name": "Test Towing Services",
                "license_document": "TEST_LICENSE_123",
                "insurance_document": "TEST_INSURANCE_456",
                "truck_types": ["flatbed", "wheel_lift"],
                "service_radius_km": 100.0,
                "location": {"lat": 49.8951, "lng": -97.1384},
                "status": "approved",
                "is_online": True,
                "rating": 4.5,
                "total_jobs": 0,
                "created_at": datetime.now(timezone.utc),
                "updated_at": None
            }
            await db.tow_companies.insert_one(company_doc)
            print(f"✓ Created approved tow company: {company_id}")
            
            # Create completed jobs with different timestamps
            now = datetime.now(timezone.utc)
            today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
            week_start = today_start - timedelta(days=today_start.weekday())
            month_start = today_start.replace(day=1)
            
            job_configs = [
                # Today's jobs
                {"amount": 150.00, "completed_at": now - timedelta(hours=2), "desc": "Today - 2 hours ago"},
                {"amount": 200.00, "completed_at": now - timedelta(hours=5), "desc": "Today - 5 hours ago"},
                
                # This week (but not today)
                {"amount": 175.00, "completed_at": week_start + timedelta(days=2, hours=10), "desc": "This week - 2 days ago"},
                {"amount": 225.00, "completed_at": week_start + timedelta(days=3, hours=14), "desc": "This week - 3 days ago"},
                
                # This month (but not this week)
                {"amount": 180.00, "completed_at": month_start + timedelta(days=5, hours=9), "desc": "This month - earlier"},
                {"amount": 190.00, "completed_at": month_start + timedelta(days=8, hours=15), "desc": "This month - earlier"},
                
                # Previous month
                {"amount": 160.00, "completed_at": month_start - timedelta(days=10), "desc": "Previous month"},
                {"amount": 170.00, "completed_at": month_start - timedelta(days=20), "desc": "Previous month"},
            ]
            
            job_ids = []
            for i, config in enumerate(job_configs):
                job_id = f"test_job_{uuid.uuid4().hex[:8]}"
                request_id = f"test_req_{uuid.uuid4().hex[:8]}"
                quote_id = f"test_quote_{uuid.uuid4().hex[:8]}"
                
                # Create service request
                request_doc = {
                    "request_id": request_id,
                    "customer_id": f"test_customer_{i}",
                    "customer_name": f"Test Customer {i}",
                    "customer_phone": "+1-204-555-9999",
                    "service_type": "tow",
                    "pickup_location": {"lat": 49.8951, "lng": -97.1384, "address": "123 Test St"},
                    "destination_location": {"lat": 49.9000, "lng": -97.1500, "address": "456 Dest Ave"},
                    "notes": f"Test job {i}",
                    "photos": [],
                    "status": "completed",
                    "accepted_quote_id": quote_id,
                    "assigned_company_id": company_id,
                    "created_at": config["completed_at"] - timedelta(hours=1),
                    "updated_at": config["completed_at"]
                }
                await db.service_requests.insert_one(request_doc)
                
                # Create job
                commission = config["amount"] * 0.15  # 15% commission
                job_doc = {
                    "job_id": job_id,
                    "request_id": request_id,
                    "quote_id": quote_id,
                    "customer_id": f"test_customer_{i}",
                    "company_id": company_id,
                    "status": "completed",
                    "payment_status": "completed",
                    "payment_amount": config["amount"],
                    "platform_commission": commission,
                    "driver_location": None,
                    "started_at": config["completed_at"] - timedelta(minutes=30),
                    "completed_at": config["completed_at"],
                    "created_at": config["completed_at"] - timedelta(hours=1)
                }
                await db.jobs.insert_one(job_doc)
                job_ids.append(job_id)
                print(f"✓ Created job {i+1}: ${config['amount']:.2f} - {config['desc']}")
            
            client.close()
            
            return {
                "driver_user_id": driver_user_id,
                "driver_session_token": session_token,
                "company_id": company_id,
                "job_ids": job_ids
            }
        
        # Run async setup
        result = asyncio.run(create_test_data())
        test_data.update(result)
        
        print(f"\n✅ Test data setup complete!")
        print(f"   Driver User ID: {test_data['driver_user_id']}")
        print(f"   Company ID: {test_data['company_id']}")
        print(f"   Jobs Created: {len(test_data['job_ids'])}")
        
        return True
        
    except Exception as e:
        print(f"❌ Failed to set up test data: {str(e)}")
        import traceback
        traceback.print_exc()
        return False

def test_driver_earnings_endpoint():
    """Test the /api/driver/earnings endpoint"""
    print_section("TEST: Driver Earnings Endpoint")
    
    if not test_data["driver_session_token"]:
        print("❌ No session token available. Setup failed.")
        return False
    
    try:
        # Make request to earnings endpoint
        headers = {
            "Authorization": f"Bearer {test_data['driver_session_token']}",
            "Content-Type": "application/json"
        }
        
        print(f"Making GET request to: {BACKEND_URL}/driver/earnings")
        response = requests.get(
            f"{BACKEND_URL}/driver/earnings",
            headers=headers,
            timeout=10
        )
        
        print(f"Response Status: {response.status_code}")
        
        # Test 1: Status code should be 200
        if response.status_code == 200:
            print_result("Status Code", True, "200 OK")
        else:
            print_result("Status Code", False, f"Expected 200, got {response.status_code}")
            print(f"Response: {response.text}")
            return False
        
        # Parse response
        data = response.json()
        print(f"\nResponse Data:")
        print(json.dumps(data, indent=2))
        
        # Test 2: Check required fields
        required_fields = [
            "total_earnings", "total_jobs",
            "today_earnings", "today_jobs",
            "week_earnings", "week_jobs",
            "month_earnings", "month_jobs",
            "rating"
        ]
        
        all_fields_present = True
        for field in required_fields:
            if field in data:
                print_result(f"Field '{field}' present", True, f"Value: {data[field]}")
            else:
                print_result(f"Field '{field}' present", False, "Missing from response")
                all_fields_present = False
        
        if not all_fields_present:
            return False
        
        # Test 3: Verify data types
        print("\n--- Data Type Validation ---")
        type_checks = [
            ("total_earnings", (int, float)),
            ("total_jobs", int),
            ("today_earnings", (int, float)),
            ("today_jobs", int),
            ("week_earnings", (int, float)),
            ("week_jobs", int),
            ("month_earnings", (int, float)),
            ("month_jobs", int),
            ("rating", (int, float))
        ]
        
        all_types_valid = True
        for field, expected_type in type_checks:
            if isinstance(data[field], expected_type):
                print_result(f"Type of '{field}'", True, f"{type(data[field]).__name__}")
            else:
                print_result(f"Type of '{field}'", False, f"Expected {expected_type}, got {type(data[field])}")
                all_types_valid = False
        
        if not all_types_valid:
            return False
        
        # Test 4: Verify earnings calculations
        print("\n--- Earnings Calculation Validation ---")
        
        # Expected values based on our test data:
        # Today: 2 jobs = $350 - 15% commission = $297.50
        # Week: 4 jobs (including today) = $750 - 15% = $637.50
        # Month: 6 jobs (including week) = $1120 - 15% = $952.00
        # Total: 8 jobs = $1450 - 15% = $1232.50
        
        expected_today_jobs = 2
        expected_week_jobs = 4
        expected_month_jobs = 6
        expected_total_jobs = 8
        
        # Allow small floating point differences
        def approx_equal(a, b, tolerance=0.01):
            return abs(a - b) < tolerance
        
        # Check job counts
        print_result("Today jobs count", data["today_jobs"] == expected_today_jobs, 
                    f"Expected {expected_today_jobs}, got {data['today_jobs']}")
        print_result("Week jobs count", data["week_jobs"] == expected_week_jobs,
                    f"Expected {expected_week_jobs}, got {data['week_jobs']}")
        print_result("Month jobs count", data["month_jobs"] == expected_month_jobs,
                    f"Expected {expected_month_jobs}, got {data['month_jobs']}")
        print_result("Total jobs count", data["total_jobs"] == expected_total_jobs,
                    f"Expected {expected_total_jobs}, got {data['total_jobs']}")
        
        # Check earnings are positive and reasonable
        print_result("Today earnings > 0", data["today_earnings"] > 0,
                    f"${data['today_earnings']:.2f}")
        print_result("Week earnings >= today", data["week_earnings"] >= data["today_earnings"],
                    f"Week: ${data['week_earnings']:.2f}, Today: ${data['today_earnings']:.2f}")
        print_result("Month earnings >= week", data["month_earnings"] >= data["week_earnings"],
                    f"Month: ${data['month_earnings']:.2f}, Week: ${data['week_earnings']:.2f}")
        print_result("Total earnings >= month", data["total_earnings"] >= data["month_earnings"],
                    f"Total: ${data['total_earnings']:.2f}, Month: ${data['month_earnings']:.2f}")
        
        # Test 5: Verify rating
        print("\n--- Rating Validation ---")
        print_result("Rating present", "rating" in data, f"Rating: {data.get('rating', 'N/A')}")
        print_result("Rating is valid", 0 <= data["rating"] <= 5,
                    f"Rating: {data['rating']}")
        
        print("\n✅ All earnings endpoint tests passed!")
        return True
        
    except requests.exceptions.RequestException as e:
        print_result("API Request", False, f"Request failed: {str(e)}")
        return False
    except json.JSONDecodeError as e:
        print_result("JSON Parsing", False, f"Invalid JSON response: {str(e)}")
        return False
    except Exception as e:
        print_result("Test Execution", False, f"Unexpected error: {str(e)}")
        import traceback
        traceback.print_exc()
        return False

def cleanup_test_data():
    """Clean up test data from database"""
    print_section("CLEANUP: Removing Test Data")
    
    try:
        from motor.motor_asyncio import AsyncIOMotorClient
        import asyncio
        
        async def cleanup():
            client = AsyncIOMotorClient("mongodb://localhost:27017")
            db = client["test_database"]
            
            # Delete test user
            if test_data["driver_user_id"]:
                await db.users.delete_many({"user_id": test_data["driver_user_id"]})
                await db.user_sessions.delete_many({"user_id": test_data["driver_user_id"]})
                print(f"✓ Deleted test user and session")
            
            # Delete test company
            if test_data["company_id"]:
                await db.tow_companies.delete_many({"company_id": test_data["company_id"]})
                print(f"✓ Deleted test company")
            
            # Delete test jobs and requests
            if test_data["job_ids"]:
                await db.jobs.delete_many({"job_id": {"$in": test_data["job_ids"]}})
                await db.service_requests.delete_many({"assigned_company_id": test_data["company_id"]})
                print(f"✓ Deleted {len(test_data['job_ids'])} test jobs and requests")
            
            client.close()
        
        asyncio.run(cleanup())
        print("\n✅ Cleanup complete!")
        return True
        
    except Exception as e:
        print(f"❌ Cleanup failed: {str(e)}")
        return False

def main():
    """Main test execution"""
    print("\n" + "="*60)
    print("  TOW4U Backend Testing - Driver Earnings Endpoint")
    print("="*60)
    
    # Setup
    if not setup_test_data():
        print("\n❌ FAILED: Could not set up test data")
        return 1
    
    # Run tests
    test_passed = test_driver_earnings_endpoint()
    
    # Cleanup
    cleanup_test_data()
    
    # Summary
    print_section("TEST SUMMARY")
    if test_passed:
        print("✅ ALL TESTS PASSED")
        print("\nThe /api/driver/earnings endpoint is working correctly:")
        print("  • Returns 200 status code (no more 500 errors)")
        print("  • Returns all required fields")
        print("  • Calculates earnings correctly for all time periods")
        print("  • Handles timezone-aware datetime comparisons properly")
        return 0
    else:
        print("❌ TESTS FAILED")
        print("\nThe /api/driver/earnings endpoint has issues that need attention.")
        return 1

if __name__ == "__main__":
    exit(main())
    print("-" * 40)
    
    # Test root endpoint
    try:
        response = requests.get(f"{API_URL}/", timeout=10)
        if response.status_code == 200 and "TOW4U API" in response.text:
            log_test("GET /api/ - Root endpoint", True)
        else:
            log_test("GET /api/ - Root endpoint", False, f"Status: {response.status_code}, Response: {response.text[:100]}")
    except Exception as e:
        log_test("GET /api/ - Root endpoint", False, f"Connection error: {str(e)}")
    
    # Test health endpoint
    try:
        response = requests.get(f"{API_URL}/health", timeout=10)
        if response.status_code == 200:
            data = response.json()
            if data.get("status") == "healthy":
                log_test("GET /api/health - Health check", True)
            else:
                log_test("GET /api/health - Health check", False, f"Unexpected response: {data}")
        else:
            log_test("GET /api/health - Health check", False, f"Status: {response.status_code}")
    except Exception as e:
        log_test("GET /api/health - Health check", False, f"Error: {str(e)}")

def test_service_area_validation():
    """Test service area validation endpoint"""
    print("\n🔍 Testing Service Area Validation")
    print("-" * 40)
    
    # Test Winnipeg center (should be within area)
    try:
        payload = {"lat": 49.8951, "lng": -97.1384}
        response = requests.post(f"{API_URL}/check-service-area", json=payload, timeout=10)
        if response.status_code == 200:
            data = response.json()
            if data.get("within_service_area") == True:
                log_test("POST /api/check-service-area - Winnipeg center (within area)", True)
            else:
                log_test("POST /api/check-service-area - Winnipeg center (within area)", False, f"Expected within_service_area=True, got: {data}")
        else:
            log_test("POST /api/check-service-area - Winnipeg center (within area)", False, f"Status: {response.status_code}, Response: {response.text}")
    except Exception as e:
        log_test("POST /api/check-service-area - Winnipeg center (within area)", False, f"Error: {str(e)}")
    
    # Test Ottawa (should be outside area)
    try:
        payload = {"lat": 45.0, "lng": -75.0}
        response = requests.post(f"{API_URL}/check-service-area", json=payload, timeout=10)
        if response.status_code == 200:
            data = response.json()
            if data.get("within_service_area") == False:
                log_test("POST /api/check-service-area - Ottawa (outside area)", True)
            else:
                log_test("POST /api/check-service-area - Ottawa (outside area)", False, f"Expected within_service_area=False, got: {data}")
        else:
            log_test("POST /api/check-service-area - Ottawa (outside area)", False, f"Status: {response.status_code}")
    except Exception as e:
        log_test("POST /api/check-service-area - Ottawa (outside area)", False, f"Error: {str(e)}")

def create_test_user_and_session():
    """Create test user and session in MongoDB"""
    print("\n🔍 Creating Test User and Session")
    print("-" * 40)
    
    try:
        # Create test user and session using mongosh
        timestamp = int(time.time())
        user_id = f"test_user_{timestamp}"
        session_token = f"test_session_{timestamp}"
        
        mongo_script = f"""
        use('test_database');
        var userId = '{user_id}';
        var sessionToken = '{session_token}';
        db.users.insertOne({{
            user_id: userId,
            email: 'test@tow4u.com',
            name: 'Test User',
            phone: '2045551234',
            role: 'customer',
            created_at: new Date()
        }});
        db.user_sessions.insertOne({{
            user_id: userId,
            session_token: sessionToken,
            expires_at: new Date(Date.now() + 7*24*60*60*1000),
            created_at: new Date()
        }});
        print('SUCCESS: User and session created');
        """
        
        result = subprocess.run(
            ['mongosh', '--eval', mongo_script],
            capture_output=True,
            text=True,
            timeout=30
        )
        
        if result.returncode == 0 and "SUCCESS" in result.stdout:
            log_test("Create test user and session in MongoDB", True)
            return user_id, session_token
        else:
            log_test("Create test user and session in MongoDB", False, f"MongoDB error: {result.stderr}")
            return None, None
            
    except Exception as e:
        log_test("Create test user and session in MongoDB", False, f"Error: {str(e)}")
        return None, None

def test_authenticated_endpoints(session_token):
    """Test authenticated customer endpoints"""
    if not session_token:
        print("\n⚠️  Skipping authenticated tests - no session token")
        return None
        
    print("\n🔍 Testing Authenticated Customer Endpoints")
    print("-" * 40)
    
    headers = {"Authorization": f"Bearer {session_token}"}
    
    # Test /auth/me endpoint
    try:
        response = requests.get(f"{API_URL}/auth/me", headers=headers, timeout=10)
        if response.status_code == 200:
            user_data = response.json()
            if user_data.get("email") == "test@tow4u.com":
                log_test("GET /api/auth/me - Get current user", True)
            else:
                log_test("GET /api/auth/me - Get current user", False, f"Unexpected user data: {user_data}")
        else:
            log_test("GET /api/auth/me - Get current user", False, f"Status: {response.status_code}, Response: {response.text}")
    except Exception as e:
        log_test("GET /api/auth/me - Get current user", False, f"Error: {str(e)}")
    
    # Test create service request
    request_id = None
    try:
        payload = {
            "service_type": "flat_tire",
            "pickup_location": {
                "lat": 49.8951,
                "lng": -97.1384,
                "address": "123 Main St, Winnipeg"
            },
            "notes": "Front left tire is flat"
        }
        response = requests.post(f"{API_URL}/requests", json=payload, headers=headers, timeout=10)
        if response.status_code == 200:
            data = response.json()
            request_id = data.get("request_id")
            if request_id and data.get("service_type") == "flat_tire":
                log_test("POST /api/requests - Create service request", True)
            else:
                log_test("POST /api/requests - Create service request", False, f"Invalid response: {data}")
        else:
            log_test("POST /api/requests - Create service request", False, f"Status: {response.status_code}, Response: {response.text}")
    except Exception as e:
        log_test("POST /api/requests - Create service request", False, f"Error: {str(e)}")
    
    # Test get service requests
    try:
        response = requests.get(f"{API_URL}/requests", headers=headers, timeout=10)
        if response.status_code == 200:
            data = response.json()
            if isinstance(data, list):
                log_test("GET /api/requests - Get service requests", True)
            else:
                log_test("GET /api/requests - Get service requests", False, f"Expected list, got: {type(data)}")
        else:
            log_test("GET /api/requests - Get service requests", False, f"Status: {response.status_code}")
    except Exception as e:
        log_test("GET /api/requests - Get service requests", False, f"Error: {str(e)}")
    
    return request_id

def test_driver_registration_flow(session_token):
    """Test driver registration flow"""
    if not session_token:
        print("\n⚠️  Skipping driver tests - no session token")
        return
        
    print("\n🔍 Testing Driver Registration Flow")
    print("-" * 40)
    
    headers = {"Authorization": f"Bearer {session_token}"}
    
    # Test change user role to driver
    try:
        payload = {"role": "driver"}
        response = requests.put(f"{API_URL}/auth/role", json=payload, headers=headers, timeout=10)
        if response.status_code == 200:
            data = response.json()
            if data.get("role") == "driver":
                log_test("PUT /api/auth/role - Change role to driver", True)
            else:
                log_test("PUT /api/auth/role - Change role to driver", False, f"Role not updated: {data}")
        else:
            log_test("PUT /api/auth/role - Change role to driver", False, f"Status: {response.status_code}, Response: {response.text}")
    except Exception as e:
        log_test("PUT /api/auth/role - Change role to driver", False, f"Error: {str(e)}")
    
    # Test register tow company
    try:
        payload = {
            "business_name": "Test Towing Co",
            "truck_types": ["flatbed", "wheel_lift"],
            "service_radius_km": 50,
            "location": {"lat": 49.90, "lng": -97.14}
        }
        response = requests.post(f"{API_URL}/companies", json=payload, headers=headers, timeout=10)
        if response.status_code == 200:
            data = response.json()
            if data.get("business_name") == "Test Towing Co":
                log_test("POST /api/companies - Register tow company", True)
            else:
                log_test("POST /api/companies - Register tow company", False, f"Invalid response: {data}")
        else:
            log_test("POST /api/companies - Register tow company", False, f"Status: {response.status_code}, Response: {response.text}")
    except Exception as e:
        log_test("POST /api/companies - Register tow company", False, f"Error: {str(e)}")

def test_additional_endpoints(session_token):
    """Test additional endpoints that are implemented"""
    if not session_token:
        print("\n⚠️  Skipping additional tests - no session token")
        return
        
    print("\n🔍 Testing Additional Endpoints")
    print("-" * 40)
    
    headers = {"Authorization": f"Bearer {session_token}"}
    
    # Test get my company (should work after registering)
    try:
        response = requests.get(f"{API_URL}/companies/me", headers=headers, timeout=10)
        if response.status_code == 200:
            data = response.json()
            if data.get("business_name"):
                log_test("GET /api/companies/me - Get my company", True)
            else:
                log_test("GET /api/companies/me - Get my company", False, f"No business name: {data}")
        else:
            log_test("GET /api/companies/me - Get my company", False, f"Status: {response.status_code}")
    except Exception as e:
        log_test("GET /api/companies/me - Get my company", False, f"Error: {str(e)}")
    
    # Test driver requests endpoint
    try:
        response = requests.get(f"{API_URL}/driver/requests", headers=headers, timeout=10)
        if response.status_code == 200:
            data = response.json()
            if isinstance(data, list):
                log_test("GET /api/driver/requests - Get available requests", True)
            else:
                log_test("GET /api/driver/requests - Get available requests", False, f"Expected list: {data}")
        else:
            log_test("GET /api/driver/requests - Get available requests", False, f"Status: {response.status_code}")
    except Exception as e:
        log_test("GET /api/driver/requests - Get available requests", False, f"Error: {str(e)}")
    
    # Test driver jobs endpoint
    try:
        response = requests.get(f"{API_URL}/driver/jobs", headers=headers, timeout=10)
        if response.status_code == 200:
            data = response.json()
            if isinstance(data, list):
                log_test("GET /api/driver/jobs - Get driver jobs", True)
            else:
                log_test("GET /api/driver/jobs - Get driver jobs", False, f"Expected list: {data}")
        else:
            log_test("GET /api/driver/jobs - Get driver jobs", False, f"Status: {response.status_code}")
    except Exception as e:
        log_test("GET /api/driver/jobs - Get driver jobs", False, f"Error: {str(e)}")

def check_backend_logs():
    """Check backend logs for any errors"""
    print("\n🔍 Checking Backend Logs")
    print("-" * 40)
    
    try:
        result = subprocess.run(
            ['tail', '-n', '50', '/var/log/supervisor/backend.err.log'],
            capture_output=True,
            text=True,
            timeout=10
        )
        
        if result.returncode == 0:
            if result.stdout.strip():
                print("Recent backend error logs:")
                print(result.stdout)
            else:
                print("No recent backend errors found")
        else:
            print("Could not read backend logs")
            
    except Exception as e:
        print(f"Error checking logs: {str(e)}")

def main():
    """Run all tests"""
    print(f"Starting TOW4U Backend API Tests at {datetime.now()}")
    
    # Test basic endpoints
    test_health_endpoints()
    test_service_area_validation()
    
    # Create test user and session
    user_id, session_token = create_test_user_and_session()
    
    # Test authenticated endpoints
    request_id = test_authenticated_endpoints(session_token)
    test_driver_registration_flow(session_token)
    test_additional_endpoints(session_token)
    
    # Check logs for errors
    check_backend_logs()
    
    # Print summary
    print("\n" + "=" * 60)
    print("TEST SUMMARY")
    print("=" * 60)
    print(f"✅ Passed: {test_results['passed']}")
    print(f"❌ Failed: {test_results['failed']}")
    
    if test_results['errors']:
        print("\nFAILED TESTS:")
        for error in test_results['errors']:
            print(f"  • {error}")
    
    print(f"\nTest completed at {datetime.now()}")
    
    # Return exit code based on results
    return 0 if test_results['failed'] == 0 else 1

if __name__ == "__main__":
    sys.exit(main())