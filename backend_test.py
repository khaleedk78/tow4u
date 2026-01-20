#!/usr/bin/env python3
"""
Comprehensive Backend Test Suite for TOW4U
Tests all features including new push notifications, reviews, location updates, earnings, and admin panel
"""

import requests
import json
from datetime import datetime, timezone, timedelta
import time

# Backend URL from environment
BACKEND_URL = "https://towpro-dashboard.preview.emergentagent.com/api"

class Colors:
    GREEN = '\033[92m'
    RED = '\033[91m'
    YELLOW = '\033[93m'
    BLUE = '\033[94m'
    END = '\033[0m'

class TestRunner:
    def __init__(self):
        self.passed = 0
        self.failed = 0
        self.tests = []
        
    def test(self, name, condition, error_msg=""):
        if condition:
            print(f"{Colors.GREEN}✓{Colors.END} {name}")
            self.passed += 1
            self.tests.append({"name": name, "status": "PASS"})
        else:
            print(f"{Colors.RED}✗{Colors.END} {name}")
            if error_msg:
                print(f"  {Colors.RED}Error: {error_msg}{Colors.END}")
            self.failed += 1
            self.tests.append({"name": name, "status": "FAIL", "error": error_msg})
    
    def summary(self):
        total = self.passed + self.failed
        print(f"\n{'='*60}")
        print(f"Test Summary: {self.passed}/{total} passed")
        if self.failed > 0:
            print(f"{Colors.RED}Failed: {self.failed}{Colors.END}")
        else:
            print(f"{Colors.GREEN}All tests passed!{Colors.END}")
        print(f"{'='*60}\n")
        return self.failed == 0

# Initialize test runner
runner = TestRunner()

print(f"\n{Colors.BLUE}{'='*60}")
print(f"TOW4U Comprehensive Backend Test Suite")
print(f"Testing: {BACKEND_URL}")
print(f"{'='*60}{Colors.END}\n")

# ============ TEST 1: Health Check ============
print(f"\n{Colors.YELLOW}[1] Health Check & Root Endpoints{Colors.END}")
try:
    resp = requests.get(f"{BACKEND_URL}/health", timeout=10)
    runner.test("GET /api/health returns 200", resp.status_code == 200)
    runner.test("Health status is 'healthy'", resp.json().get("status") == "healthy")
except Exception as e:
    runner.test("GET /api/health", False, str(e))

try:
    resp = requests.get(f"{BACKEND_URL}/", timeout=10)
    runner.test("GET /api/ returns 200", resp.status_code == 200)
    runner.test("Root returns TOW4U API message", "TOW4U" in resp.json().get("message", ""))
except Exception as e:
    runner.test("GET /api/", False, str(e))

# ============ TEST 2: Create Test Users ============
print(f"\n{Colors.YELLOW}[2] User Creation & Authentication{Colors.END}")

# Create customer user
customer_data = {
    "user_id": f"test_customer_{int(time.time())}",
    "email": "emily.rodriguez@example.com",
    "name": "Emily Rodriguez",
    "phone": "+1-204-555-0123",
    "role": "customer"
}

# Create driver user
driver_data = {
    "user_id": f"test_driver_{int(time.time())}",
    "email": "james.wilson@towpro.com",
    "name": "James Wilson",
    "phone": "+1-204-555-0456",
    "role": "driver"
}

# Insert users directly into database (simulating auth)
from pymongo import MongoClient
mongo_client = MongoClient("mongodb://localhost:27017")
db = mongo_client["test_database"]

# Insert customer
customer_data["created_at"] = datetime.now(timezone.utc)
customer_data["updated_at"] = None
db.users.insert_one(customer_data.copy())
customer_token = f"test_token_customer_{int(time.time())}"
db.user_sessions.insert_one({
    "user_id": customer_data["user_id"],
    "session_token": customer_token,
    "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
    "created_at": datetime.now(timezone.utc)
})

# Insert driver
driver_data["created_at"] = datetime.now(timezone.utc)
driver_data["updated_at"] = None
db.users.insert_one(driver_data.copy())
driver_token = f"test_token_driver_{int(time.time())}"
db.user_sessions.insert_one({
    "user_id": driver_data["user_id"],
    "session_token": driver_token,
    "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
    "created_at": datetime.now(timezone.utc)
})

# Create admin user with admin role (first set of admin endpoints use user-based auth)
admin_data = {
    "user_id": f"test_admin_{int(time.time())}",
    "email": "admin@tow4u.com",
    "name": "Admin User",
    "phone": "+1-204-555-9999",
    "role": "admin",
    "created_at": datetime.now(timezone.utc),
    "updated_at": None
}
db.users.insert_one(admin_data.copy())
admin_token = f"test_token_admin_{int(time.time())}"
db.user_sessions.insert_one({
    "user_id": admin_data["user_id"],
    "session_token": admin_token,
    "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
    "created_at": datetime.now(timezone.utc)
})

print(f"Created test users: Customer, Driver, Admin")
runner.test("Test users created successfully", True)

# ============ TEST 3: Push Notification Token Registration ============
print(f"\n{Colors.YELLOW}[3] Push Notification System{Colors.END}")

# Register push token for customer
try:
    resp = requests.post(
        f"{BACKEND_URL}/push-tokens",
        headers={"Authorization": f"Bearer {customer_token}"},
        json={
            "expo_push_token": "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]",
            "device_type": "ios"
        },
        timeout=10
    )
    runner.test("POST /api/push-tokens (customer) returns 200", resp.status_code == 200)
    
    # Verify token stored in database
    token_doc = db.push_tokens.find_one({"user_id": customer_data["user_id"]})
    runner.test("Push token stored in database", token_doc is not None)
    runner.test("Push token matches", token_doc.get("expo_push_token") == "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]")
except Exception as e:
    runner.test("POST /api/push-tokens (customer)", False, str(e))

# Register push token for driver
try:
    resp = requests.post(
        f"{BACKEND_URL}/push-tokens",
        headers={"Authorization": f"Bearer {driver_token}"},
        json={
            "expo_push_token": "ExponentPushToken[yyyyyyyyyyyyyyyyyyyyyy]",
            "device_type": "android"
        },
        timeout=10
    )
    runner.test("POST /api/push-tokens (driver) returns 200", resp.status_code == 200)
except Exception as e:
    runner.test("POST /api/push-tokens (driver)", False, str(e))

# ============ TEST 4: Create Tow Company ============
print(f"\n{Colors.YELLOW}[4] Tow Company Registration{Colors.END}")

try:
    resp = requests.post(
        f"{BACKEND_URL}/companies",
        headers={"Authorization": f"Bearer {driver_token}"},
        json={
            "business_name": "Wilson's Towing & Recovery",
            "license_document": "base64_license_doc",
            "insurance_document": "base64_insurance_doc",
            "truck_types": ["flatbed", "wheel_lift"],
            "service_radius_km": 100.0,
            "location": {"lat": 49.8951, "lng": -97.1384}
        },
        timeout=10
    )
    runner.test("POST /api/companies returns 200", resp.status_code == 200)
    company_data = resp.json()
    company_id = company_data.get("company_id")
    runner.test("Company ID returned", company_id is not None)
    runner.test("Company status is PENDING", company_data.get("status") == "pending")
except Exception as e:
    runner.test("POST /api/companies", False, str(e))
    company_id = None

# ============ TEST 5: Admin Panel - Approve Company ============
print(f"\n{Colors.YELLOW}[5] Admin Panel - Company Management{Colors.END}")

# Test admin stats
try:
    resp = requests.get(
        f"{BACKEND_URL}/admin/stats",
        headers={"Authorization": f"Bearer {admin_token}"},
        timeout=10
    )
    runner.test("GET /api/admin/stats returns 200", resp.status_code == 200)
    stats = resp.json()
    runner.test("Stats contains total_customers", "total_customers" in stats)
    runner.test("Stats contains total_companies", "total_companies" in stats)
    runner.test("Stats contains completed_jobs", "completed_jobs" in stats)
except Exception as e:
    runner.test("GET /api/admin/stats", False, str(e))

# Test get all companies
try:
    resp = requests.get(
        f"{BACKEND_URL}/admin/companies",
        headers={"Authorization": f"Bearer {admin_token}"},
        timeout=10
    )
    runner.test("GET /api/admin/companies returns 200", resp.status_code == 200)
except Exception as e:
    runner.test("GET /api/admin/companies", False, str(e))

# Test filter by status
try:
    resp = requests.get(
        f"{BACKEND_URL}/admin/companies?status=pending",
        headers={"Authorization": f"Bearer {admin_token}"},
        timeout=10
    )
    runner.test("GET /api/admin/companies?status=pending returns 200", resp.status_code == 200)
except Exception as e:
    runner.test("GET /api/admin/companies?status=pending", False, str(e))

# Approve company
if company_id:
    try:
        resp = requests.put(
            f"{BACKEND_URL}/admin/companies/{company_id}/approve",
            headers={"Authorization": f"Bearer {admin_token}"},
            timeout=10
        )
        runner.test("PUT /api/admin/companies/{id}/approve returns 200", resp.status_code == 200)
        
        # Verify company is approved
        company_doc = db.tow_companies.find_one({"company_id": company_id})
        runner.test("Company status updated to APPROVED", company_doc.get("status") == "approved")
    except Exception as e:
        runner.test("PUT /api/admin/companies/{id}/approve", False, str(e))

# Test admin unauthorized access
try:
    resp = requests.get(
        f"{BACKEND_URL}/admin/stats",
        headers={"Authorization": f"Bearer {customer_token}"},
        timeout=10
    )
    runner.test("Admin endpoint rejects non-admin user", resp.status_code == 403)
except Exception as e:
    runner.test("Admin authorization check", False, str(e))

# ============ TEST 6: Service Request Creation ============
print(f"\n{Colors.YELLOW}[6] Service Request Creation{Colors.END}")

try:
    resp = requests.post(
        f"{BACKEND_URL}/requests",
        headers={"Authorization": f"Bearer {customer_token}"},
        json={
            "service_type": "tow",
            "pickup_location": {
                "lat": 49.8951,
                "lng": -97.1384,
                "address": "123 Main Street, Winnipeg, MB"
            },
            "destination_location": {
                "lat": 49.9000,
                "lng": -97.1500,
                "address": "456 Repair Shop Ave, Winnipeg, MB"
            },
            "notes": "Car won't start, needs tow to mechanic",
            "photos": []
        },
        timeout=10
    )
    runner.test("POST /api/requests returns 200", resp.status_code == 200)
    request_data = resp.json()
    request_id = request_data.get("request_id")
    runner.test("Request ID returned", request_id is not None)
    runner.test("Request status is PENDING", request_data.get("status") == "pending")
except Exception as e:
    runner.test("POST /api/requests", False, str(e))
    request_id = None

# ============ TEST 7: Quote Submission ============
print(f"\n{Colors.YELLOW}[7] Quote Submission{Colors.END}")

if request_id:
    try:
        resp = requests.post(
            f"{BACKEND_URL}/quotes",
            headers={"Authorization": f"Bearer {driver_token}"},
            json={
                "request_id": request_id,
                "price": 185.00,
                "eta_minutes": 20,
                "notes": "I'm nearby and can be there quickly!"
            },
            timeout=10
        )
        runner.test("POST /api/quotes returns 200", resp.status_code == 200)
        quote_data = resp.json()
        quote_id = quote_data.get("quote_id")
        runner.test("Quote ID returned", quote_id is not None)
        runner.test("Quote status is PENDING", quote_data.get("status") == "pending")
        runner.test("Quote price is correct", quote_data.get("price") == 185.00)
    except Exception as e:
        runner.test("POST /api/quotes", False, str(e))
        quote_id = None
else:
    quote_id = None

# ============ TEST 8: Quote Acceptance & Job Creation ============
print(f"\n{Colors.YELLOW}[8] Quote Acceptance & Job Creation{Colors.END}")

if quote_id:
    try:
        resp = requests.put(
            f"{BACKEND_URL}/quotes/{quote_id}/accept",
            headers={"Authorization": f"Bearer {customer_token}"},
            timeout=10
        )
        runner.test("PUT /api/quotes/{id}/accept returns 200", resp.status_code == 200)
        job_data = resp.json()
        job_id = job_data.get("job_id")
        runner.test("Job ID returned", job_id is not None)
        runner.test("Job status is ACCEPTED", job_data.get("status") == "accepted")
        runner.test("Payment amount is correct", job_data.get("payment_amount") == 185.00)
        runner.test("Platform commission calculated (15%)", job_data.get("platform_commission") == 185.00 * 0.15)
    except Exception as e:
        runner.test("PUT /api/quotes/{id}/accept", False, str(e))
        job_id = None
else:
    job_id = None

# ============ TEST 9: Job Lifecycle - Start Job ============
print(f"\n{Colors.YELLOW}[9] Job Lifecycle - Start Job{Colors.END}")

if job_id:
    try:
        resp = requests.put(
            f"{BACKEND_URL}/jobs/{job_id}/start",
            headers={"Authorization": f"Bearer {driver_token}"},
            timeout=10
        )
        runner.test("PUT /api/jobs/{id}/start returns 200", resp.status_code == 200)
        
        # Verify job status updated
        job_doc = db.jobs.find_one({"job_id": job_id})
        runner.test("Job status updated to IN_PROGRESS", job_doc.get("status") == "in_progress")
        runner.test("Job started_at timestamp set", job_doc.get("started_at") is not None)
    except Exception as e:
        runner.test("PUT /api/jobs/{id}/start", False, str(e))

# ============ TEST 10: Location Updates ============
print(f"\n{Colors.YELLOW}[10] Driver Location Updates{Colors.END}")

if job_id:
    # Test location update 1
    try:
        resp = requests.put(
            f"{BACKEND_URL}/jobs/{job_id}/location",
            headers={"Authorization": f"Bearer {driver_token}"},
            json={
                "location": {"lat": 49.8960, "lng": -97.1390}
            },
            timeout=10
        )
        runner.test("PUT /api/jobs/{id}/location (update 1) returns 200", resp.status_code == 200)
        
        # Verify location stored
        job_doc = db.jobs.find_one({"job_id": job_id})
        driver_loc = job_doc.get("driver_location")
        runner.test("Location stored as driver_location", driver_loc is not None)
        runner.test("Location lat is correct", driver_loc.get("lat") == 49.8960)
        runner.test("Location lng is correct", driver_loc.get("lng") == -97.1390)
    except Exception as e:
        runner.test("PUT /api/jobs/{id}/location (update 1)", False, str(e))
    
    # Test location update 2 (simulate driver moving)
    try:
        resp = requests.put(
            f"{BACKEND_URL}/jobs/{job_id}/location",
            headers={"Authorization": f"Bearer {driver_token}"},
            json={
                "location": {"lat": 49.8970, "lng": -97.1400}
            },
            timeout=10
        )
        runner.test("PUT /api/jobs/{id}/location (update 2) returns 200", resp.status_code == 200)
        
        # Verify location updated
        job_doc = db.jobs.find_one({"job_id": job_id})
        driver_loc = job_doc.get("driver_location")
        runner.test("Location updated correctly", driver_loc.get("lat") == 49.8970)
    except Exception as e:
        runner.test("PUT /api/jobs/{id}/location (update 2)", False, str(e))
    
    # Test invalid coordinates
    try:
        resp = requests.put(
            f"{BACKEND_URL}/jobs/{job_id}/location",
            headers={"Authorization": f"Bearer {driver_token}"},
            json={
                "location": {"lat": 200, "lng": -97.1400}  # Invalid lat
            },
            timeout=10
        )
        runner.test("Invalid coordinates rejected", resp.status_code == 400)
    except Exception as e:
        runner.test("Invalid coordinates validation", False, str(e))

# ============ TEST 11: Complete Job ============
print(f"\n{Colors.YELLOW}[11] Job Lifecycle - Complete Job{Colors.END}")

if job_id:
    try:
        resp = requests.put(
            f"{BACKEND_URL}/jobs/{job_id}/complete",
            headers={"Authorization": f"Bearer {driver_token}"},
            timeout=10
        )
        runner.test("PUT /api/jobs/{id}/complete returns 200", resp.status_code == 200)
        
        # Verify job status updated
        job_doc = db.jobs.find_one({"job_id": job_id})
        runner.test("Job status updated to COMPLETED", job_doc.get("status") == "completed")
        runner.test("Job completed_at timestamp set", job_doc.get("completed_at") is not None)
        runner.test("Payment status updated to completed", job_doc.get("payment_status") == "completed")
    except Exception as e:
        runner.test("PUT /api/jobs/{id}/complete", False, str(e))

# ============ TEST 12: Enhanced Reviews System ============
print(f"\n{Colors.YELLOW}[12] Enhanced Reviews System{Colors.END}")

if job_id:
    # Test create review
    try:
        resp = requests.post(
            f"{BACKEND_URL}/reviews",
            headers={"Authorization": f"Bearer {customer_token}"},
            json={
                "job_id": job_id,
                "rating": 5,
                "comment": "Excellent service! James was professional and arrived quickly. Highly recommend Wilson's Towing!",
                "photos": []
            },
            timeout=10
        )
        runner.test("POST /api/reviews returns 200", resp.status_code == 200)
        review_data = resp.json()
        review_id = review_data.get("review_id")
        runner.test("Review ID returned", review_id is not None)
        runner.test("Review rating is correct", review_data.get("rating") == 5)
        runner.test("Review comment stored", review_data.get("comment") is not None)
        
        # Verify company rating updated
        company_doc = db.tow_companies.find_one({"company_id": company_id})
        runner.test("Company rating updated after review", company_doc.get("rating") > 0)
    except Exception as e:
        runner.test("POST /api/reviews", False, str(e))
        review_id = None
    
    # Test duplicate review (should fail)
    try:
        resp = requests.post(
            f"{BACKEND_URL}/reviews",
            headers={"Authorization": f"Bearer {customer_token}"},
            json={
                "job_id": job_id,
                "rating": 4,
                "comment": "Another review"
            },
            timeout=10
        )
        runner.test("Duplicate review rejected", resp.status_code == 400)
    except Exception as e:
        runner.test("Duplicate review validation", False, str(e))
    
    # Test invalid rating (should fail)
    # Create another job for this test
    test_job_id = f"job_test_{int(time.time())}"
    db.jobs.insert_one({
        "job_id": test_job_id,
        "request_id": request_id,
        "quote_id": quote_id,
        "customer_id": customer_data["user_id"],
        "company_id": company_id,
        "status": "completed",
        "payment_status": "completed",
        "payment_amount": 100.0,
        "platform_commission": 15.0,
        "completed_at": datetime.now(timezone.utc),
        "created_at": datetime.now(timezone.utc)
    })
    
    try:
        resp = requests.post(
            f"{BACKEND_URL}/reviews",
            headers={"Authorization": f"Bearer {customer_token}"},
            json={
                "job_id": test_job_id,
                "rating": 6,  # Invalid rating
                "comment": "Test"
            },
            timeout=10
        )
        runner.test("Invalid rating (6) rejected", resp.status_code == 400)
    except Exception as e:
        runner.test("Invalid rating validation", False, str(e))
    
    try:
        resp = requests.post(
            f"{BACKEND_URL}/reviews",
            headers={"Authorization": f"Bearer {customer_token}"},
            json={
                "job_id": test_job_id,
                "rating": 0,  # Invalid rating
                "comment": "Test"
            },
            timeout=10
        )
        runner.test("Invalid rating (0) rejected", resp.status_code == 400)
    except Exception as e:
        runner.test("Invalid rating (0) validation", False, str(e))
    
    # Test get company reviews
    if company_id:
        try:
            resp = requests.get(
                f"{BACKEND_URL}/reviews/company/{company_id}",
                timeout=10
            )
            runner.test("GET /api/reviews/company/{id} returns 200", resp.status_code == 200)
            reviews = resp.json()
            runner.test("Company reviews returned as list", isinstance(reviews, list))
            runner.test("Company has at least one review", len(reviews) > 0)
        except Exception as e:
            runner.test("GET /api/reviews/company/{id}", False, str(e))
    
    # Test get job review
    try:
        resp = requests.get(
            f"{BACKEND_URL}/reviews/job/{job_id}",
            timeout=10
        )
        runner.test("GET /api/reviews/job/{id} returns 200", resp.status_code == 200)
        job_review = resp.json()
        runner.test("Job review returned", job_review is not None)
    except Exception as e:
        runner.test("GET /api/reviews/job/{id}", False, str(e))
    
    # Test company response to review
    if review_id:
        try:
            resp = requests.post(
                f"{BACKEND_URL}/reviews/{review_id}/respond",
                headers={"Authorization": f"Bearer {driver_token}"},
                json={
                    "response_text": "Thank you Emily! We're glad we could help you. Your satisfaction is our priority!"
                },
                timeout=10
            )
            runner.test("POST /api/reviews/{id}/respond returns 200", resp.status_code == 200)
            
            # Verify response stored
            review_doc = db.reviews.find_one({"review_id": review_id})
            runner.test("Company response stored", review_doc.get("company_response") is not None)
            runner.test("Response timestamp set", review_doc.get("response_at") is not None)
        except Exception as e:
            runner.test("POST /api/reviews/{id}/respond", False, str(e))

# Test review on non-completed job (should fail)
# Create a non-completed job
non_completed_job_id = f"job_nc_{int(time.time())}"
db.jobs.insert_one({
    "job_id": non_completed_job_id,
    "request_id": request_id,
    "quote_id": quote_id,
    "customer_id": customer_data["user_id"],
    "company_id": company_id,
    "status": "in_progress",  # Not completed
    "payment_status": "authorized",
    "payment_amount": 100.0,
    "platform_commission": 15.0,
    "created_at": datetime.now(timezone.utc)
})

try:
    resp = requests.post(
        f"{BACKEND_URL}/reviews",
        headers={"Authorization": f"Bearer {customer_token}"},
        json={
            "job_id": non_completed_job_id,
            "rating": 5,
            "comment": "Test"
        },
        timeout=10
    )
    runner.test("Review on non-completed job rejected", resp.status_code == 400)
except Exception as e:
    runner.test("Non-completed job review validation", False, str(e))

# ============ TEST 13: Driver Earnings Dashboard ============
print(f"\n{Colors.YELLOW}[13] Driver Earnings Dashboard{Colors.END}")

# Create additional completed jobs for earnings testing
now = datetime.now(timezone.utc)
today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
week_start = today_start - timedelta(days=today_start.weekday())
month_start = today_start.replace(day=1)

# Job completed today
db.jobs.insert_one({
    "job_id": f"job_today_{int(time.time())}",
    "request_id": request_id,
    "quote_id": quote_id,
    "customer_id": customer_data["user_id"],
    "company_id": company_id,
    "status": "completed",
    "payment_status": "completed",
    "payment_amount": 150.0,
    "platform_commission": 22.5,
    "completed_at": now,
    "created_at": now
})

# Job completed this week (but not today)
db.jobs.insert_one({
    "job_id": f"job_week_{int(time.time())}",
    "request_id": request_id,
    "quote_id": quote_id,
    "customer_id": customer_data["user_id"],
    "company_id": company_id,
    "status": "completed",
    "payment_status": "completed",
    "payment_amount": 200.0,
    "platform_commission": 30.0,
    "completed_at": week_start + timedelta(days=2),
    "created_at": week_start + timedelta(days=2)
})

# Job completed this month (but not this week)
db.jobs.insert_one({
    "job_id": f"job_month_{int(time.time())}",
    "request_id": request_id,
    "quote_id": quote_id,
    "customer_id": customer_data["user_id"],
    "company_id": company_id,
    "status": "completed",
    "payment_status": "completed",
    "payment_amount": 175.0,
    "platform_commission": 26.25,
    "completed_at": month_start + timedelta(days=5),
    "created_at": month_start + timedelta(days=5)
})

try:
    resp = requests.get(
        f"{BACKEND_URL}/driver/earnings",
        headers={"Authorization": f"Bearer {driver_token}"},
        timeout=10
    )
    runner.test("GET /api/driver/earnings returns 200", resp.status_code == 200)
    earnings = resp.json()
    
    # Verify all required fields present
    runner.test("Earnings contains total_earnings", "total_earnings" in earnings)
    runner.test("Earnings contains total_jobs", "total_jobs" in earnings)
    runner.test("Earnings contains today_earnings", "today_earnings" in earnings)
    runner.test("Earnings contains today_jobs", "today_jobs" in earnings)
    runner.test("Earnings contains week_earnings", "week_earnings" in earnings)
    runner.test("Earnings contains week_jobs", "week_jobs" in earnings)
    runner.test("Earnings contains month_earnings", "month_earnings" in earnings)
    runner.test("Earnings contains month_jobs", "month_jobs" in earnings)
    runner.test("Earnings contains rating", "rating" in earnings)
    
    # Verify commission calculation (15%)
    runner.test("Today earnings calculated correctly", earnings.get("today_earnings") >= 127.5)
    runner.test("Week earnings >= today earnings", earnings.get("week_earnings") >= earnings.get("today_earnings"))
    runner.test("Month earnings >= week earnings", earnings.get("month_earnings") >= earnings.get("week_earnings"))
    runner.test("Total earnings >= month earnings", earnings.get("total_earnings") >= earnings.get("month_earnings"))
    
    # Verify job counts
    runner.test("Today jobs count > 0", earnings.get("today_jobs") > 0)
    runner.test("Total jobs >= today jobs", earnings.get("total_jobs") >= earnings.get("today_jobs"))
    
except Exception as e:
    runner.test("GET /api/driver/earnings", False, str(e))

# ============ TEST 14: Edge Cases & Validations ============
print(f"\n{Colors.YELLOW}[14] Edge Cases & Validations{Colors.END}")

# Test update location for non-existent job
try:
    resp = requests.put(
        f"{BACKEND_URL}/jobs/nonexistent_job_id/location",
        headers={"Authorization": f"Bearer {driver_token}"},
        json={
            "location": {"lat": 49.8960, "lng": -97.1390}
        },
        timeout=10
    )
    runner.test("Update location for non-existent job rejected", resp.status_code == 404)
except Exception as e:
    runner.test("Non-existent job location update validation", False, str(e))

# Test unauthorized access to driver endpoints
try:
    resp = requests.get(
        f"{BACKEND_URL}/driver/earnings",
        headers={"Authorization": f"Bearer {customer_token}"},
        timeout=10
    )
    runner.test("Customer cannot access driver earnings", resp.status_code == 403)
except Exception as e:
    runner.test("Driver endpoint authorization", False, str(e))

# Test service area validation
try:
    resp = requests.post(
        f"{BACKEND_URL}/check-service-area",
        json={
            "lat": 45.4215,  # Portland, OR - outside service area
            "lng": -122.6261
        },
        timeout=10
    )
    runner.test("POST /api/check-service-area returns 200", resp.status_code == 200)
    result = resp.json()
    runner.test("Location outside service area detected", result.get("within_service_area") == False)
except Exception as e:
    runner.test("Service area validation", False, str(e))

# Test company rejection
test_company_id = f"company_test_{int(time.time())}"
db.tow_companies.insert_one({
    "company_id": test_company_id,
    "user_id": driver_data["user_id"],
    "business_name": "Test Company",
    "status": "pending",
    "is_online": False,
    "rating": 0.0,
    "total_jobs": 0,
    "created_at": datetime.now(timezone.utc)
})

try:
    resp = requests.put(
        f"{BACKEND_URL}/admin/companies/{test_company_id}/reject",
        headers={"Authorization": f"Bearer {admin_token}"},
        timeout=10
    )
    runner.test("PUT /api/admin/companies/{id}/reject returns 200", resp.status_code == 200)
    
    # Verify status updated
    company_doc = db.tow_companies.find_one({"company_id": test_company_id})
    runner.test("Company status updated to REJECTED", company_doc.get("status") == "rejected")
except Exception as e:
    runner.test("PUT /api/admin/companies/{id}/reject", False, str(e))

# ============ CLEANUP ============
print(f"\n{Colors.YELLOW}[15] Cleanup Test Data{Colors.END}")

try:
    # Clean up test data
    db.users.delete_many({"user_id": {"$regex": "^test_"}})
    db.user_sessions.delete_many({"session_token": {"$regex": "^test_token_"}})
    db.tow_companies.delete_many({"company_id": {"$regex": "^company_"}})
    db.jobs.delete_many({"job_id": {"$regex": "^job_"}})
    db.reviews.delete_many({"review_id": {"$regex": "^review_"}})
    db.push_tokens.delete_many({"user_id": {"$regex": "^test_"}})
    db.service_requests.delete_many({"request_id": {"$regex": "^req_"}})
    db.quotes.delete_many({"quote_id": {"$regex": "^quote_"}})
    
    print(f"{Colors.GREEN}Test data cleaned up successfully{Colors.END}")
    runner.test("Test data cleanup", True)
except Exception as e:
    print(f"{Colors.RED}Cleanup failed: {str(e)}{Colors.END}")
    runner.test("Test data cleanup", False, str(e))

# ============ FINAL SUMMARY ============
success = runner.summary()

if success:
    print(f"{Colors.GREEN}✅ All tests passed! TOW4U backend is working correctly.{Colors.END}\n")
    exit(0)
else:
    print(f"{Colors.RED}❌ Some tests failed. Please review the errors above.{Colors.END}\n")
    exit(1)
