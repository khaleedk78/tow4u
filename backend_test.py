#!/usr/bin/env python3
"""
TOW4U Backend API Testing Script
Tests all backend endpoints for the towing and roadside assistance app
"""

import requests
import json
import time
import subprocess
import sys
from datetime import datetime

# Get backend URL from frontend .env file
def get_backend_url():
    try:
        with open('/app/frontend/.env', 'r') as f:
            for line in f:
                if line.startswith('EXPO_PUBLIC_BACKEND_URL='):
                    return line.split('=', 1)[1].strip()
    except:
        pass
    return "http://localhost:8001"

BASE_URL = get_backend_url()
API_URL = f"{BASE_URL}/api"

print(f"Testing TOW4U Backend API at: {API_URL}")
print("=" * 60)

# Test results tracking
test_results = {
    "passed": 0,
    "failed": 0,
    "errors": []
}

def log_test(test_name, success, details=""):
    """Log test results"""
    if success:
        print(f"✅ {test_name}")
        test_results["passed"] += 1
    else:
        print(f"❌ {test_name}: {details}")
        test_results["failed"] += 1
        test_results["errors"].append(f"{test_name}: {details}")

def test_health_endpoints():
    """Test basic health and root endpoints"""
    print("\n🔍 Testing Health & Basic Endpoints")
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