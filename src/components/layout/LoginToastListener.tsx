"use client";

import { useEffect } from "react";
import { toast } from "sonner";

export function LoginToastListener() {
  useEffect(() => {
    if (sessionStorage.getItem("ytk_login_welcome") === "1") {
      sessionStorage.removeItem("ytk_login_welcome");
      toast.success("Welcome to Admin, you are logged in!", {
        description: "Yuva Talim Kendra Satra Portal is ready.",
        duration: 2500,
      });
    }
  }, []);

  return null;
}