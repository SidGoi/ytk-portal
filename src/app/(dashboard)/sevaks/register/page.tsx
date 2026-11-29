import { SevakRegistrationForm } from "@/components/sevaks/SevakRegistrationForm";
import { ShareRegistrationLinkButton } from "@/components/sevaks/ShareRegistrationLinkButton";

export default function SevakRegistrationPage() {
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <ShareRegistrationLinkButton />
      </div>
      <SevakRegistrationForm />
    </div>
  );
}
