import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import {
  resendVerification,
  saveSession,
  signin,
  verifyEmailCode,
} from "../../services/authService";
import Button from "../ui/Button";
import CustomLoader from "../ui/CustomLoader";
import Input from "../ui/Input";
import Label from "../ui/Label";

/**
 * Enter the emailed code, then get signed in. PrivateRoute sends accounts
 * without a finished profile to profile setup before /home.
 */
function VerifyEmailForm({ email, password, onSignInFailed }) {
  const [verificationCode, setVerificationCode] = useState(Array(6).fill(""));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const verificationInputRefs = useRef([]);
  const navigate = useNavigate();

  useEffect(() => {
    verificationInputRefs.current[0]?.focus();
  }, []);

  const enterApp = (session) => {
    saveSession(session);
    navigate("/home", { replace: true });
  };

  const handleVerificationCodeChange = (index, value) => {
    const newCode = [...verificationCode];
    newCode[index] = value;
    setVerificationCode(newCode);

    if (value && index < 5) {
      verificationInputRefs.current[index + 1]?.focus();
    }
  };

  const handleVerificationCodePaste = (e) => {
    e.preventDefault();
    const pastedCode = e.clipboardData
      .getData("text")
      .trim()
      .slice(0, 6)
      .split("");
    const newCode = [...verificationCode];
    pastedCode.forEach((digit, index) => {
      newCode[index] = digit;
    });
    setVerificationCode(newCode);
    verificationInputRefs.current[pastedCode.length - 1]?.focus();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      await verifyEmailCode(email, verificationCode.join(""));
    } catch (err) {
      setError(err.message || "Verification failed");
      setIsLoading(false);
      return;
    }

    try {
      const data = await signin(email, password);
      if (data?.jwt_token) {
        enterApp(data);
        return;
      }
    } catch (err) {
      console.error("Automatic sign-in after verification failed:", err);
    }
    onSignInFailed();
  };

  const handleResend = async () => {
    setIsResending(true);
    setError("");
    setNotice("");
    try {
      const data = await resendVerification(email, password);
      if (data?.jwt_token) {
        enterApp(data);
        return;
      }
      setNotice(data.message);
    } catch (err) {
      setError(err.message || "Could not send a new code");
    }
    setIsResending(false);
  };

  return (
    <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
      <div className="rounded-2xl bg-white shadow-xl p-8 space-y-6">
        <p className="text-center text-sm text-gray-600 mb-4">
          We&apos;ve sent a verification code to {email}. Please enter it below.
        </p>
        {error && (
          <p role="alert" className="text-center text-sm text-red-500">
            {error}
          </p>
        )}
        <div className="space-y-1">
          <Label
            htmlFor="verification-code"
            className="block text-sm font-medium text-gray-700"
          >
            Verification Code
          </Label>
          <div
            className="flex justify-between mt-1"
            onPaste={handleVerificationCodePaste}
          >
            {verificationCode.map((digit, index) => (
              <Input
                key={index}
                ref={(el) => {
                  verificationInputRefs.current[index] = el;
                }}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digit}
                onChange={(e) =>
                  handleVerificationCodeChange(index, e.target.value)
                }
                className="w-12 h-12 text-center text-2xl border-gray-300 rounded-md focus:ring-green-500 focus:border-green-500"
              />
            ))}
          </div>
        </div>
        <div className="text-center text-sm text-gray-600" aria-live="polite">
          {notice || "Didn't get it? Check your spam folder."}{" "}
          <button
            type="button"
            onClick={handleResend}
            disabled={isLoading || isResending}
            className="font-medium text-green-600 hover:text-green-500 disabled:opacity-50"
          >
            {isResending ? "Sending..." : "Send a new code"}
          </button>
        </div>
      </div>
      <div>
        <Button
          type="submit"
          disabled={isLoading || isResending}
          className="group relative w-full flex justify-center py-3 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 transition-colors duration-200"
        >
          {isLoading ? (
            <>
              <CustomLoader />
              <span className="ml-2">Verifying...</span>
            </>
          ) : (
            <>
              Verify Email
              <ArrowRight className="ml-2 h-4 w-4" />
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

export default VerifyEmailForm;
