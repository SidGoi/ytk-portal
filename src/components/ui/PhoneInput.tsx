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
  error?: string;
  dataField?: string;
}

export function PhoneInput({
  label,
  countryCode,
  mobileNo,
  onCountryChange,
  onNumberChange,
  required,
  error,
  dataField,
}: PhoneInputProps) {
  const rule = COUNTRY_RULES[countryCode] || { label: countryCode, digits: 10 };
  const isLengthMismatch = mobileNo.length > 0 && mobileNo.length !== rule.digits;
  const errorMsg =
    error ||
    (isLengthMismatch
      ? `Must be exactly ${rule.digits} digits for ${countryCode}.`
      : "");

  return (
    <div data-field={dataField} className="space-y-1.5 min-w-0">
      <label className="block text-xs font-medium text-slate-700">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>
      <div className="flex gap-2 min-w-0">
        <select
          value={countryCode}
          onChange={(e) => {
            onCountryChange(e.target.value);
            onNumberChange("");
          }}
          className="w-24 sm:w-28 shrink-0 h-10 rounded-lg border border-slate-300 bg-white px-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none cursor-pointer"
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
          aria-invalid={Boolean(errorMsg)}
          className={`flex-1 min-w-0 h-10 rounded-lg border px-3 text-sm focus:outline-none focus:ring-2 transition ${
            errorMsg
              ? "border-rose-500 ring-2 ring-rose-500/20 focus:border-rose-600 focus:ring-rose-500/20"
              : "border-slate-300 focus:border-blue-600 focus:ring-blue-600/20"
          }`}
        />
      </div>
      {errorMsg && (
        <p className="text-[11px] font-medium text-rose-600">{errorMsg}</p>
      )}
    </div>
  );
}