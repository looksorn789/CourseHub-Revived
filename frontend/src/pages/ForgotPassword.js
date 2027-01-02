import React, { useState } from "react";
import { requestResetPassword } from "../services/authService";
import {
  AuthLink, Field, FormError, Spread, SubmitButton,
} from "../components/auth/AuthParts";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);
    try {
      await requestResetPassword(email);
      setIsLoading(false);
      setIsSubmitted(true);
    } catch (err) {
      const errorMessage =
        err.message || "Something went wrong, please try again.";
      if (errorMessage.includes("Email not found")) {
        setError(
          "The email you entered is not registered. Please try again with a registered email.",
        );
      } else {
        setError(errorMessage);
      }
      setIsLoading(false);
    }
  };

  return (
    <Spread
      number={5}
      title={isSubmitted ? "Check your email" : "Forgot your password?"}
      intro={isSubmitted ? "" : "It happens. We'll email you a link to choose a new one."}
    >
      {isSubmitted ? (
        <p role="status" className="text-gray-700">
          We&apos;ve sent a reset link to <strong className="break-all">{email}</strong>. Open it to
          choose a new password.
        </p>
      ) : (
        <form className="space-y-7" onSubmit={handleSubmit}>
          <Field
            id="email-address"
            name="email"
            type="email"
            label="Email"
            autoComplete="email"
            placeholder="you@school.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <FormError>{error}</FormError>
          <SubmitButton busy={isLoading} busyText="Sending...">
            Send reset link
          </SubmitButton>
        </form>
      )}
      <p className="mt-7 text-center text-sm">
        <AuthLink to="/signin">Back to log in</AuthLink>
      </p>
    </Spread>
  );
}
