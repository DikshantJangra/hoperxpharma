'use client';

import React, { useState } from 'react';
import { GSTINInput } from '@/components/suppliers/GSTINInput';
import { GSTINCaptchaModal } from '@/components/suppliers/GSTINCaptchaModal';
import { useGSTINVerify } from '@/hooks/useGSTINVerify';

export default function TestGSTINPage() {
    const [gstin, setGstin] = useState('');
    
    const handleVerifySuccess = (data: any) => {
        console.log('Verification Success!', data);
        alert(`Verified! Legal Name: ${data.legalName}`);
    };
    
    const gstinHook = useGSTINVerify(handleVerifySuccess);
    
    return (
        <div className="min-h-screen bg-gray-50 p-8">
            <div className="max-w-2xl mx-auto bg-white rounded-lg shadow-lg p-8">
                <h1 className="text-3xl font-bold mb-2">GSTIN Verification Test</h1>
                <p className="text-gray-600 mb-8">Test the GSTIN verification component</p>
                
                <div className="space-y-6">
                    <GSTINInput
                        value={gstin}
                        onChange={setGstin}
                        onVerifyClick={gstinHook.startVerification}
                        verifyState={gstinHook.state}
                    />
                    
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                        <h3 className="font-semibold text-blue-900 mb-2">Test GSTINs:</h3>
                        <ul className="text-sm text-blue-800 space-y-1">
                            <li>• 27AABCU9603R1ZX (Valid format)</li>
                            <li>• 29AABCU9603R1ZX (Valid format)</li>
                            <li>• 27AABCU9603R1ZZ (Invalid checksum)</li>
                        </ul>
                    </div>
                    
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                        <h3 className="font-semibold text-gray-900 mb-2">Current State:</h3>
                        <pre className="text-xs bg-white p-3 rounded border border-gray-200 overflow-auto">
{JSON.stringify({
    state: gstinHook.state,
    gstin: gstin,
    hasError: !!gstinHook.error,
    error: gstinHook.error
}, null, 2)}
                        </pre>
                    </div>
                </div>
            </div>
            
            <GSTINCaptchaModal gstin={gstin} hook={gstinHook} />
        </div>
    );
}
