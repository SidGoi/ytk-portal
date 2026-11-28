"use client";

export const COUNTRY_RULES: Record<string, { label: string; digits: number }> = {
  "+91": { label: "+91 (IN)", digits: 10 },
  "+1": { label: "+1 (US/CA)", digits: 10 },
  "+44": { label: "+44 (UK)", digits: 10 },
  "+61": { label: "+61 (AU)", digits: 9 },
  "+971": { label: "+971 (UAE)", digits: 9 },
  "+254": { label: "+254 (KE)", digits: 9 },
};

interface PhoneInputProps {
  label: string;
  countryCode: string;
  mobileNo: string;
  onCountryChange: (code: string) => void;
  onNumberChange: (num: string) => void;
  required?: boolean;
}

export function PhoneInput({
  label,
  countryCode,
  mobileNo,
  onCountryChange,
  onNumberChange,
  required,
}: PhoneInputProps) {
  const rule = COUNTRY_RULES[countryCode] || { label: countryCode, digits: 10 };
  const isInvalid = mobileNo.length > 0 && mobileNo.length !== rule.digits;

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-slate-700">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>
      <div className="flex gap-2">
        <select
          value={countryCode}
          onChange={(e) => {
            onCountryChange(e.target.value);
            onNumberChange("");
          }}
          className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
        >
          {Object.entries(COUNTRY_RULES).map(([code, info]) => (
            <option key={code} value={code}>
              {info.label}
            </option>
          ))}
        </select>
        <input
          type="text"
          inputMode="numeric"
          maxLength={rule.digits}
          value={mobileNo}
          onChange={(e) => onNumberChange(e.target.value.replace(/\D/g, ""))}
          placeholder={`${rule.digits}-digit number`}
          className={`flex-1 rounded-lg border px-3 py-2 text-sm focus:outline-none ${
            isInvalid ? "border-rose-400 focus:border-rose-500" : "border-slate-300 focus:border-blue-600"
          }`}
        />
      </div>
      {isInvalid && (
        <p className="text-[11px] text-rose-600">
          Must be exactly {rule.digits} digits for {countryCode}.
        </p>
      )}
    </div>
  );
}