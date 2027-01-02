import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  resendVerification,
  saveSession,
  signin,
  verifyEmailCode,
} from "../../services/authService";
import { FormError, SubmitButton, TextButton } from "./AuthParts";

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
    <form className="space-y-7" onSubmit={handleSubmit}>
      <p className="text-gray-700">
        We&apos;ve sent a 6-digit code to <strong className="break-all">{email}</strong>.
      </p>
      <div
        role="group"
        aria-label="Verification code"
        className="flex gap-3"
        onPaste={handleVerificationCodePaste}
      >
        {verificationCode.map((digit, index) => (
          <div key={index} className="ink-field min-w-0 flex-1">
            <input
              ref={(el) => {
                verificationInputRefs.current[index] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={index === 0 ? "one-time-code" : "off"}
              aria-label={`Digit ${index + 1}`}
              maxLength={1}
              value={digit}
              onChange={(e) => handleVerificationCodeChange(index, e.target.value)}
              className="text-center font-display !text-2xl"
            />
          </div>
        ))}
      </div>
      <FormError>{error}</FormError>
      <SubmitButton busy={isLoading} busyText="Verifying..." disabled={isResending}>
        Verify email
      </SubmitButton>
      <p className="text-center text-sm text-gray-600" aria-live="polite">
        {notice || "Didn't get it? Check your spam folder."}{" "}
        <TextButton onClick={handleResend} disabled={isLoading || isResending}>
          {isResending ? "Sending..." : "Send a new code"}
        </TextButton>
      </p>
    </form>
  );
}

export default VerifyEmailForm;
