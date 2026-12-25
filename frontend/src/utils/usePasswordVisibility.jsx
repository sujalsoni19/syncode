import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export const usePasswordVisibility = () => {
  const [showPassword, setShowPassword] = useState(false);

  const togglePasswordVisibility = () => {
    setShowPassword((prev) => !prev);
  };

  const PasswordVisibilityButton = () => (
    <button
      type="button"
      onClick={togglePasswordVisibility}
      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
      aria-label={showPassword ? "Hide password" : "Show password"}
    >
      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>
  );

  return {
    passwordType: showPassword ? "text" : "password",
    PasswordVisibilityButton,
  };
};