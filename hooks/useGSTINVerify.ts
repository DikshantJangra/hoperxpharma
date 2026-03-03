import { useState, useCallback } from 'react';
import { apiClient } from '@/lib/api/client';

const STATES = {
    IDLE: 'idle',
    LOADING_CAPTCHA: 'loading_captcha',
    AWAITING_CAPTCHA: 'awaiting_captcha',
    VERIFYING: 'verifying',
    SUCCESS: 'success',
    ERROR: 'error'
} as const;

type State = typeof STATES[keyof typeof STATES];

interface CaptchaData {
    sessionId: string;
    captchaImage: string;
}

interface SupplierData {
    gstin: string;
    legalName: string;
    tradeName: string;
    status: string;
    registrationDate: string;
    businessType: string;
    gstType: string;
    address: string;
    stateJurisdiction: string;
    businessNature: string[];
    einvoiceEnabled: boolean;
}

export function useGSTINVerify(onSuccess?: (data: SupplierData) => void) {
    const [state, setState] = useState<State>(STATES.IDLE);
    const [captchaData, setCaptchaData] = useState<CaptchaData | null>(null);
    const [captchaInput, setCaptchaInput] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [supplierData, setSupplierData] = useState<SupplierData | null>(null);

    const startVerification = useCallback(async () => {
        setState(STATES.LOADING_CAPTCHA);
        setError(null);
        
        try {
            const response = await apiClient.get('/gstin/captcha');
            
            if (!response.data.success) {
                throw new Error('Portal unavailable');
            }
            
            setCaptchaData(response.data.data);
            setCaptchaInput('');
            setState(STATES.AWAITING_CAPTCHA);
        } catch (e: any) {
            setError('GST portal is currently unavailable. You can continue filling the form manually.');
            setState(STATES.ERROR);
        }
    }, []);

    const submitCaptcha = useCallback(async (gstin: string) => {
        if (!captchaInput.trim()) return;
        
        setState(STATES.VERIFYING);
        
        try {
            const response = await apiClient.post('/gstin/verify', {
                gstin,
                sessionId: captchaData?.sessionId,
                captcha: captchaInput.trim(),
            });
            
            if (!response.data.success) {
                const errorCode = response.data.error;
                
                if (errorCode === 'SESSION_EXPIRED') {
                    setError('Session expired. Please try again.');
                } else if (errorCode === 'GSTIN_NOT_FOUND') {
                    setError('GSTIN not found on GST portal. Check and retry.');
                } else {
                    setError('Wrong captcha or portal error. Try again.');
                }
                
                setState(STATES.ERROR);
                return;
            }
            
            setSupplierData(response.data.data);
            setState(STATES.SUCCESS);
            onSuccess?.(response.data.data);
        } catch (e: any) {
            const errorCode = e.response?.data?.error;
            
            if (errorCode === 'SESSION_EXPIRED') {
                setError('Session expired. Please click "Try Again" to get a new captcha.');
            } else if (errorCode === 'GSTIN_NOT_FOUND') {
                setError('This GSTIN was not found on the GST portal. Please verify the number or continue manually.');
            } else {
                setError('Unable to verify at this time. The GST portal may be down. You can continue filling the form manually.');
            }
            
            setState(STATES.ERROR);
        }
    }, [captchaData, captchaInput, onSuccess]);

    const retry = useCallback(() => {
        setState(STATES.IDLE);
        setError(null);
        setCaptchaData(null);
    }, []);

    return {
        state,
        STATES,
        captchaData,
        captchaInput,
        setCaptchaInput,
        error,
        supplierData,
        startVerification,
        submitCaptcha,
        retry
    };
}
