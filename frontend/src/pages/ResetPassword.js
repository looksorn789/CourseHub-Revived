import React, { useState } from "react";
import { resetPassword } from "../services/authService";
import {
  ButtonLink, Field, FormError, Spread, SubmitButton, useShowPassword,
} from "../components/auth/AuthParts";
import { useParams } from "react-router-dom";

export default function ResetPassword() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordType, showToggle] = useShowPassword();
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [error, setError] = useState("");
  const { token } = useParams();
  const matches = password !== "" && confirmPassword === password;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsLoading(true);
    try {
      await resetPassword(token, password);
      setIsLoading(false);
      setIsSubmitted(true);
    } catch (err) {
      setError(err.message || "Something went wrong, please try again.");
      setIsLoading(false);
    }
  };

  if (isSubmitted) {
    return (
      <Spread number={7} title="Password changed" intro="You can now log in with your new password.">
        <ButtonLink to="/signin">Go to log in</ButtonLink>
      </Spread>
    );
  }

  return (
    <Spread number={7} title="Choose a new password" intro="Then log in with it as usual.">
      <form className="space-y-7" onSubmit={handleSubmit}>
        <Field
          id="password"
          name="password"
          type={passwordType}
          label="New password"
          action={showToggle}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <Field
          id="confirm-password"
          name="confirm-password"
          type={passwordType}
          label="Confirm new password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          done={matches}
          required
        />
        <FormError>{error}</FormError>
        <SubmitButton busy={isLoading} busyText="Saving...">
          Save new password
        </SubmitButton>
      </form>
    </Spread>
  );
}
