import { FiX, FiRefreshCw } from 'react-icons/fi';

interface GSTINCaptchaModalProps {
    gstin: string;
    hook: any;
}

export function GSTINCaptchaModal({ gstin, hook }: GSTINCaptchaModalProps) {
    const { state, STATES, captchaData, captchaInput, setCaptchaInput, error, retry } = hook;

    if (state === STATES.IDLE) return null;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
                <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
                    <div>
                        <h3 className="text-lg font-semibold text-gray-900">Verify GSTIN on GST Portal</h3>
                        <span className="inline-block mt-1 px-2 py-1 bg-blue-50 text-blue-700 text-xs font-mono rounded">
                            {gstin}
                        </span>
                    </div>
                    <button
                        onClick={retry}
                        className="text-gray-400 hover:text-gray-600"
                    >
                        <FiX size={24} />
                    </button>
                </div>

                {state === STATES.LOADING_CAPTCHA && (
                    <div className="px-6 py-8 text-center">
                        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-4"></div>
                        <p className="text-gray-600">Fetching captcha from GST portal...</p>
                    </div>
                )}

                {state === STATES.AWAITING_CAPTCHA && (
                    <div className="px-6 py-6">
                        <p className="text-sm text-gray-600 mb-4">
                            Type the characters shown below to verify this GSTIN live:
                        </p>
                        <div className="bg-gray-50 p-4 rounded-lg mb-4 flex justify-center">
                            <img
                                src={`data:image/png;base64,${captchaData.captchaImage}`}
                                alt="GST portal captcha"
                                className="max-w-full h-auto"
                            />
                        </div>
                        <input
                            type="text"
                            autoFocus
                            maxLength={8}
                            value={captchaInput}
                            onChange={e => setCaptchaInput(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && hook.submitCaptcha(gstin)}
                            placeholder="Enter captcha text"
                            className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 mb-4"
                        />
                        <div className="flex gap-3">
                            <button
                                onClick={hook.startVerification}
                                className="flex-1 px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 flex items-center justify-center gap-2"
                            >
                                <FiRefreshCw size={16} />
                                Refresh Captcha
                            </button>
                            <button
                                onClick={() => hook.submitCaptcha(gstin)}
                                disabled={!captchaInput.trim()}
                                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                Verify GSTIN
                            </button>
                        </div>
                    </div>
                )}

                {state === STATES.VERIFYING && (
                    <div className="px-6 py-8 text-center">
                        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-4"></div>
                        <p className="text-gray-600">Verifying with GST portal...</p>
                    </div>
                )}

                {state === STATES.ERROR && (
                    <div className="px-6 py-6">
                        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
                            <p className="text-red-800 text-sm font-semibold mb-1">Verification Failed</p>
                            <p className="text-red-700 text-sm">{error}</p>
                        </div>
                        
                        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                            <p className="text-blue-800 text-sm">
                                <strong>Don't worry!</strong> You can continue filling the form manually. 
                                The GSTIN format is valid and will be saved.
                            </p>
                        </div>
                        
                        <div className="flex gap-3">
                            <button
                                onClick={retry}
                                className="flex-1 px-4 py-2 border border-blue-600 text-blue-600 rounded-md hover:bg-blue-50"
                            >
                                Try Again
                            </button>
                            <button
                                onClick={retry}
                                className="flex-1 px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700"
                            >
                                Continue Manually
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
