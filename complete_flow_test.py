#!/usr/bin/env python3
"""
Comprehensive TOW4U Backend API Test - Complete Flow
"""

import requests
import subprocess
import time
import json

def create_test_data():
    """Create test user, session, and approved company"""
    timestamp = int(time.time())
    user_id = f'test_user_{timestamp}'
    session_token = f'test_session_{timestamp}'
    company_id = f'company_{timestamp}'
    
    mongo_script = f'''
    use('test_database');
    var userId = '{user_id}';
    var sessionToken = '{session_token}';
    var companyId = '{company_id}';
    
    // Create customer user
    db.users.insertOne({{
        user_id: userId + '_customer',
        email: 'customer@tow4u.com',
        name: 'Test Customer',
        phone: '2045551234',
        role: 'customer',
        created_at: new Date()
    }});
    
    // Create customer session
    db.user_sessions.insertOne({{
        user_id: userId + '_customer',
        session_token: sessionToken + '_customer',
        expires_at: new Date(Date.now() + 7*24*60*60*1000),
        created_at: new Date()
    }});
    
    // Create driver user
    db.users.insertOne({{
        user_id: userId,
        email: 'driver@tow4u.com',
        name: 'Test Driver',
        phone: '2045555678',
        role: 'driver',
        created_at: new Date()
    }});
    
    // Create driver session
    db.user_sessions.insertOne({{
        user_id: userId,
        session_token: sessionToken,
        expires_at: new Date(Date.now() + 7*24*60*60*1000),
        created_at: new Date()
    }});
    
    // Create approved company
    db.tow_companies.insertOne({{
        company_id: companyId,
        user_id: userId,
        business_name: 'Test Towing Co',
        truck_types: ['flatbed', 'wheel_lift'],
        service_radius_km: 50,
        location: {{lat: 49.90, lng: -97.14}},
        status: 'approved',
        is_online: true,
        rating: 4.5,
        total_jobs: 0,
        created_at: new Date()
    }});
    
    print('SUCCESS: Test data created');
    '''
    
    result = subprocess.run(['mongosh', '--eval', mongo_script], capture_output=True, text=True)
    if 'SUCCESS' in result.stdout:
        return {
            'customer_token': f'{session_token}_customer',
            'driver_token': session_token,
            'user_id': user_id,
            'company_id': company_id
        }
    else:
        print(f"MongoDB error: {result.stderr}")
        return None

def test_complete_flow():
    """Test the complete TOW4U flow"""
    base_url = 'https://towpro-dashboard.preview.emergentagent.com/api'
    
    print("🔧 Creating test data...")
    test_data = create_test_data()
    if not test_data:
        print("❌ Failed to create test data")
        return False
    
    customer_headers = {'Authorization': f'Bearer {test_data["customer_token"]}'}
    driver_headers = {'Authorization': f'Bearer {test_data["driver_token"]}'}
    
    print("\\n🔍 Testing Complete TOW4U Flow")
    print("=" * 50)
    
    # 1. Customer creates service request
    print("\\n1️⃣ Customer creates service request...")
    request_payload = {
        "service_type": "flat_tire",
        "pickup_location": {
            "lat": 49.8951,
            "lng": -97.1384,
            "address": "123 Main St, Winnipeg"
        },
        "notes": "Front left tire is flat - urgent"
    }
    
    response = requests.post(f'{base_url}/requests', json=request_payload, headers=customer_headers)
    if response.status_code == 200:
        request_data = response.json()
        request_id = request_data['request_id']
        print(f"✅ Service request created: {request_id}")
    else:
        print(f"❌ Failed to create request: {response.text}")
        return False
    
    # 2. Driver sees available requests
    print("\\n2️⃣ Driver checks available requests...")
    response = requests.get(f'{base_url}/driver/requests', headers=driver_headers)
    if response.status_code == 200:
        available_requests = response.json()
        print(f"✅ Driver sees {len(available_requests)} available requests")
        
        # Find our request
        our_request = None
        for req in available_requests:
            if req['request_id'] == request_id:
                our_request = req
                break
        
        if our_request:
            print(f"✅ Our request found with distance: {our_request.get('distance_km', 'N/A')} km")
        else:
            print("❌ Our request not found in available requests")
    else:
        print(f"❌ Failed to get available requests: {response.text}")
        return False
    
    # 3. Driver submits quote
    print("\\n3️⃣ Driver submits quote...")
    quote_payload = {
        "request_id": request_id,
        "price": 125.0,
        "eta_minutes": 25,
        "notes": "Professional flat tire repair service"
    }
    
    response = requests.post(f'{base_url}/quotes', json=quote_payload, headers=driver_headers)
    if response.status_code == 200:
        quote_data = response.json()
        quote_id = quote_data['quote_id']
        print(f"✅ Quote submitted: {quote_id} - Price: ${quote_data['price']}")
    else:
        print(f"❌ Failed to submit quote: {response.text}")
        return False
    
    # 4. Customer sees quotes
    print("\\n4️⃣ Customer checks quotes...")
    response = requests.get(f'{base_url}/requests/{request_id}/quotes', headers=customer_headers)
    if response.status_code == 200:
        quotes = response.json()
        print(f"✅ Customer sees {len(quotes)} quotes")
        if quotes:
            quote = quotes[0]
            print(f"   Quote details: ${quote['price']} - ETA: {quote['eta_minutes']} min")
    else:
        print(f"❌ Failed to get quotes: {response.text}")
        return False
    
    # 5. Customer accepts quote
    print("\\n5️⃣ Customer accepts quote...")
    response = requests.put(f'{base_url}/quotes/{quote_id}/accept', headers=customer_headers)
    if response.status_code == 200:
        job_data = response.json()
        job_id = job_data['job_id']
        print(f"✅ Quote accepted - Job created: {job_id}")
    else:
        print(f"❌ Failed to accept quote: {response.text}")
        return False
    
    # 6. Driver checks jobs
    print("\\n6️⃣ Driver checks active jobs...")
    response = requests.get(f'{base_url}/driver/jobs', headers=driver_headers)
    if response.status_code == 200:
        jobs = response.json()
        print(f"✅ Driver has {len(jobs)} jobs")
        
        # Find our job
        our_job = None
        for job in jobs:
            if job['job_id'] == job_id:
                our_job = job
                break
        
        if our_job:
            print(f"   Job status: {our_job['status']}")
            print(f"   Payment amount: ${our_job['payment_amount']}")
    else:
        print(f"❌ Failed to get driver jobs: {response.text}")
        return False
    
    # 7. Driver starts job
    print("\\n7️⃣ Driver starts job...")
    response = requests.put(f'{base_url}/jobs/{job_id}/start', headers=driver_headers)
    if response.status_code == 200:
        print("✅ Job started successfully")
    else:
        print(f"❌ Failed to start job: {response.text}")
        return False
    
    # 8. Driver updates location
    print("\\n8️⃣ Driver updates location...")
    location_payload = {
        "location": {"lat": 49.895, "lng": -97.138}
    }
    response = requests.put(f'{base_url}/jobs/{job_id}/location', json=location_payload, headers=driver_headers)
    if response.status_code == 200:
        print("✅ Driver location updated")
    else:
        print(f"❌ Failed to update location: {response.text}")
    
    # 9. Driver completes job
    print("\\n9️⃣ Driver completes job...")
    response = requests.put(f'{base_url}/jobs/{job_id}/complete', headers=driver_headers)
    if response.status_code == 200:
        print("✅ Job completed successfully")
    else:
        print(f"❌ Failed to complete job: {response.text}")
        return False
    
    # 10. Check driver earnings
    print("\\n🔟 Check driver earnings...")
    response = requests.get(f'{base_url}/driver/earnings', headers=driver_headers)
    if response.status_code == 200:
        earnings = response.json()
        print(f"✅ Driver earnings updated:")
        print(f"   Total earnings: ${earnings['total_earnings']}")
        print(f"   Total jobs: {earnings['total_jobs']}")
        print(f"   Today earnings: ${earnings['today_earnings']}")
        print(f"   Rating: {earnings['rating']}")
    else:
        print(f"❌ Failed to get earnings: {response.text}")
    
    # 11. Test chat functionality
    print("\\n1️⃣1️⃣ Test job chat...")
    message_payload = {
        "message": "I'm on my way to help with your flat tire!"
    }
    response = requests.post(f'{base_url}/jobs/{job_id}/messages', json=message_payload, headers=driver_headers)
    if response.status_code == 200:
        print("✅ Chat message sent")
        
        # Get messages
        response = requests.get(f'{base_url}/jobs/{job_id}/messages', headers=customer_headers)
        if response.status_code == 200:
            messages = response.json()
            print(f"✅ Retrieved {len(messages)} chat messages")
        else:
            print(f"❌ Failed to get messages: {response.text}")
    else:
        print(f"❌ Failed to send message: {response.text}")
    
    print("\\n" + "=" * 50)
    print("🎉 COMPLETE FLOW TEST FINISHED!")
    print("=" * 50)
    
    return True

if __name__ == "__main__":
    success = test_complete_flow()
    exit(0 if success else 1)