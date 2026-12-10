import React, { useEffect, useState } from "react";
import axios from "axios";
import toast, { Toaster } from "react-hot-toast";
import { useLocation, useNavigate } from "react-router-dom";

export default function ChangePassword({ embedded = false }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [requestSubmitted, setRequestSubmitted] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const token = new URLSearchParams(location.search).get("token");
    if (token) {
      setResetToken(token);
      navigate(location.pathname, { replace: true });
    }
  }, [location.pathname, location.search, navigate]);

  const requestReset = async event => {
    event.preventDefault();
    if (!email.trim()) return toast.error("Enter your email address.");

    try {
      setSubmitting(true);
      await axios.post("/api/auth/password-reset/request", { email: email.trim() });
      setRequestSubmitted(true);
    } catch (err) {
      toast.error(err.response?.data?.error || "Unable to request a reset link.");
    } finally {
      setSubmitting(false);
    }
  };

  const resetPassword = async event => {
    event.preventDefault();
    if (newPassword !== confirmPassword) return toast.error("Passwords don't match.");
    if (newPassword.length < 8) return toast.error("Use at least 8 characters for your password.");

    try {
      setSubmitting(true);
      await axios.post("/api/auth/password-reset/confirm", {
        token: resetToken,
        newPassword,
      });
      setDone(true);
      toast.success("Password updated!");
    } catch (err) {
      toast.error(err.response?.data?.error || "Unable to reset your password.");
    } finally {
      setSubmitting(false);
    }
  };

  const panel = (
    <section className="security-panel">
      <Toaster />
        <h2 className="security-panel-title">
          🔑 Reset Password
        </h2>
        <p className="security-panel-description">
          {resetToken
            ? "Choose a new password for your account."
            : "Enter your account email and we’ll send you a secure password reset link."}
        </p>

        {done ? (
          <div className="security-panel-success">
            ✅ Password updated successfully!
            <button
              onClick={() => window.location.hash = "#/login"}
              className="security-panel-link"
            >
              Back to Login
            </button>
          </div>
        ) : resetToken ? (
          <form onSubmit={resetPassword} className="security-panel-form">
            <div>
              <label className="security-panel-label" htmlFor="reset-new-password">
                New Password
              </label>
              <input
                id="reset-new-password"
                type="password"
                value={newPassword}
                onChange={event => setNewPassword(event.target.value)}
                placeholder="At least 8 characters"
                className="security-panel-input"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                required
              />
            </div>
            <div>
              <label className="security-panel-label" htmlFor="reset-confirm-password">
                Confirm Password
              </label>
              <input
                id="reset-confirm-password"
                type="password"
                value={confirmPassword}
                onChange={event => setConfirmPassword(event.target.value)}
                placeholder="Confirm new password"
                className="security-panel-input"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                required
              />
            </div>
            <button type="submit" className="security-panel-submit" disabled={submitting}>
              {submitting ? "Updating..." : "Update Password"}
            </button>
            <button
              type="button"
              onClick={() => {
                setResetToken("");
                navigate("/changepassword", { replace: true });
              }}
              className="security-panel-link"
            >
              Request a new reset link
            </button>
          </form>
        ) : requestSubmitted ? (
          <div className="security-panel-success">
            If an account exists for that email, you’ll receive a reset link shortly. Check your inbox and spam folder.
            <p className="security-panel-note">
              The link expires after 20 minutes. If it does not arrive, you can request another link in a minute.
            </p>
            <button
              type="button"
              onClick={() => setRequestSubmitted(false)}
              className="security-panel-link"
            >
              Request another link
            </button>
          </div>
        ) : (
          <form onSubmit={requestReset} className="security-panel-form">
            <div>
              <label className="security-panel-label" htmlFor="reset-email">
                Email Address
              </label>
              <input
                id="reset-email"
                type="email"
                value={email}
                onChange={event => setEmail(event.target.value)}
                placeholder="Enter your email"
                className="security-panel-input"
                autoComplete="email"
                maxLength={254}
                required
              />
            </div>
            <button type="submit" className="security-panel-submit" disabled={submitting}>
              {submitting ? "Sending..." : "Send Reset Link"}
            </button>
          </form>
        )}
    </section>
  );

  return embedded ? panel : (
    <div className="security-panel-page">
      {panel}
    </div>
  );
}