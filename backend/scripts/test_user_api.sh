#!/bin/bash

# Test what the /api/v1/user/me endpoint returns for globalhopebiotech user

echo "Testing /api/v1/user/me endpoint..."
echo ""

# Get token (you'll need to replace this with actual token)
echo "To test, run this in browser console while logged in:"
echo ""
echo "fetch('/api/v1/user/me', {"
echo "  headers: { 'Authorization': 'Bearer ' + localStorage.getItem('token') }"
echo "})"
echo ".then(r => r.json())"
echo ".then(d => console.log(JSON.stringify(d, null, 2)))"
echo ""
echo "Then check if subscription.activeVerticals includes 'pos' and 'finance'"
