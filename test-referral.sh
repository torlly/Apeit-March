#!/bin/bash

# Quick test script for referral system
# Make sure your dev server is running on localhost:3000

echo "🧪 Testing Referral System..."
echo ""

echo "1️⃣ Testing Eligibility WITHOUT Referrer..."
curl -s -X POST http://localhost:3000/api/eligibility \
  -H "Content-Type: application/json" \
  -d '{"walletAddress": "0x1234567890123456789012345678901234567890"}' \
  | jq '{walletAddress, isEligible, cashbackAmount, refereeAmount, referrerAmount, referrerWallet}'

echo ""
echo "2️⃣ Testing Eligibility WITH Referrer..."
curl -s -X POST http://localhost:3000/api/eligibility \
  -H "Content-Type: application/json" \
  -d '{
    "walletAddress": "0x1111111111111111111111111111111111111111",
    "referredBy": "0x2222222222222222222222222222222222222222"
  }' \
  | jq '{walletAddress, isEligible, cashbackAmount, refereeAmount, referrerAmount, referrerWallet}'

echo ""
echo "3️⃣ Testing Monthly Calculation..."
MONTH=$(date +%m)
YEAR=$(date +%Y)
curl -s -X POST http://localhost:3000/api/monthly-calculation \
  -H "Content-Type: application/json" \
  -d "{
    \"month\": $MONTH,
    \"year\": $YEAR
  }" \
  | jq '.summary'

echo ""
echo "✅ Tests completed!"

