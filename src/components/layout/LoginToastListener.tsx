"use client";

import { useEffect } from "react";
import { toast } from "sonner";

export function LoginToastListener() {
  useEffect(() => {
    if (sessionStorage.getItem("ytk_login_welcome") === "1") {
      sessionStorage.removeItem("ytk_login_welcome");
      toast.success("Jay Swaminarayan, you are logged in!", {
        duration: 2500,
      });
    }
  }, []);

  return null;
}