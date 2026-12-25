import { useState, useEffect } from 'react';
import { FiCheckCircle } from 'react-icons/fi';

const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function checksum(g: string) {
    let f = 2, s = 0;
    for (let i = 13; i >= 0; i--) {
        const a = f * CHARS.indexOf(g[i]);
        f = f === 2 ? 1 : 2;
        s += Math.floor(a / 36) + (a % 36);
    }
    return CHARS[(36 - (s % 36)) % 36];
}

function isValidFormat(g: string) {
    return g.length === 15 &&
        /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g) &&
        checksum(g.slice(0, 14)) === g[14];
}

interface GSTINInputProps {
    value: string;
    onChange: (value: string) => void;
    onVerifyClick: () => void;
    verifyState: string;
    error?: string;
}

export function GSTINInput({ value, onChange, onVerifyClick, verifyState, error }: GSTINInputProps) {
    const [touched, setTouched] = useState(false);
    const val = (value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const isValid = isValidFormat(val);
    const showError = touched && val.length === 15 && !isValid;
    const showButton = isValid && verifyState === 'idle';

    return (
        <div className="gstin-input-wrap">
            <label className="block text-sm font-medium text-gray-700 mb-1">
                GSTIN <span className="text-gray-400 font-normal">(Optional)</span>
            </label>
            <div className="flex items-center gap-2">
                <input
                    type="text"
                    maxLength={15}
                    value={val}
                    onChange={e => {
                        setTouched(true);
                        onChange(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                    }}
                    className={`flex-1 px-3 py-2 border rounded-md focus:ring-emerald-500 focus:border-emerald-500 ${
                        isValid ? 'border-green-500' : showError || error ? 'border-red-500' : 'border-gray-300'
                    }`}
                    placeholder="e.g. 27AABCU9603R1ZX"
                />
                {showButton && (
                    <button
                        type="button"
                        onClick={onVerifyClick}
                        className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 whitespace-nowrap text-sm font-medium flex items-center gap-1"
                        title="Verify GSTIN and auto-fill supplier details"
                    >
                        <FiCheckCircle size={16} />
                        Verify & Auto-fill
                    </button>
                )}
                {verifyState === 'success' && (
                    <span className="flex items-center gap-1 text-green-600 text-sm font-medium">
                        <FiCheckCircle size={18} />
                        Verified
                    </span>
                )}
            </div>
            {showError && (
                <p className="text-red-500 text-xs mt-1">Invalid GSTIN format or checksum</p>
            )}
            {error && (
                <p className="text-red-500 text-xs mt-1">{error}</p>
            )}
            {val.length > 0 && val.length < 15 && (
                <p className="text-gray-500 text-xs mt-1">{15 - val.length} more characters needed</p>
            )}
            {isValid && verifyState === 'idle' && (
                <p className="text-blue-600 text-xs mt-1 flex items-center gap-1">
                    <FiCheckCircle size={12} />
                    Valid format! Click "Verify & Auto-fill" to fetch details from GST portal, or continue filling manually
                </p>
            )}
        </div>
    );
}
