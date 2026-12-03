"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { FloatingMenuPortal } from "@/components/ui/FloatingMenuPortal";

export interface CountryPhoneRule {
  iso: string;
  name: string;
  code: string;
  minDigits: number;
  maxDigits: number;
  startsWith?: RegExp;
}

export const COUNTRY_PHONE_CODES: CountryPhoneRule[] = [
  { iso: "IN", name: "India", code: "+91", minDigits: 10, maxDigits: 10, startsWith: /^[6-9]/ },
  { iso: "AF", name: "Afghanistan", code: "+93", minDigits: 9, maxDigits: 9 },
  { iso: "AL", name: "Albania", code: "+355", minDigits: 9, maxDigits: 9 },
  { iso: "DZ", name: "Algeria", code: "+213", minDigits: 9, maxDigits: 9 },
  { iso: "AS", name: "American Samoa", code: "+1684", minDigits: 7, maxDigits: 7 },
  { iso: "AD", name: "Andorra", code: "+376", minDigits: 6, maxDigits: 9 },
  { iso: "AO", name: "Angola", code: "+244", minDigits: 9, maxDigits: 9 },
  { iso: "AI", name: "Anguilla", code: "+1264", minDigits: 7, maxDigits: 7 },
  { iso: "AG", name: "Antigua and Barbuda", code: "+1268", minDigits: 7, maxDigits: 7 },
  { iso: "AR", name: "Argentina", code: "+54", minDigits: 10, maxDigits: 11 },
  { iso: "AM", name: "Armenia", code: "+374", minDigits: 8, maxDigits: 8 },
  { iso: "AW", name: "Aruba", code: "+297", minDigits: 7, maxDigits: 7 },
  { iso: "AU", name: "Australia", code: "+61", minDigits: 9, maxDigits: 9 },
  { iso: "AT", name: "Austria", code: "+43", minDigits: 7, maxDigits: 13 },
  { iso: "AZ", name: "Azerbaijan", code: "+994", minDigits: 9, maxDigits: 9 },
  { iso: "BS", name: "Bahamas", code: "+1242", minDigits: 7, maxDigits: 7 },
  { iso: "BH", name: "Bahrain", code: "+973", minDigits: 8, maxDigits: 8 },
  { iso: "BD", name: "Bangladesh", code: "+880", minDigits: 10, maxDigits: 10 },
  { iso: "BB", name: "Barbados", code: "+1246", minDigits: 7, maxDigits: 7 },
  { iso: "BY", name: "Belarus", code: "+375", minDigits: 9, maxDigits: 9 },
  { iso: "BE", name: "Belgium", code: "+32", minDigits: 8, maxDigits: 9 },
  { iso: "BZ", name: "Belize", code: "+501", minDigits: 7, maxDigits: 7 },
  { iso: "BJ", name: "Benin", code: "+229", minDigits: 8, maxDigits: 10 },
  { iso: "BM", name: "Bermuda", code: "+1441", minDigits: 7, maxDigits: 7 },
  { iso: "BT", name: "Bhutan", code: "+975", minDigits: 8, maxDigits: 8 },
  { iso: "BO", name: "Bolivia", code: "+591", minDigits: 8, maxDigits: 8 },
  { iso: "BA", name: "Bosnia and Herzegovina", code: "+387", minDigits: 8, maxDigits: 9 },
  { iso: "BW", name: "Botswana", code: "+267", minDigits: 7, maxDigits: 8 },
  { iso: "BR", name: "Brazil", code: "+55", minDigits: 10, maxDigits: 11 },
  { iso: "IO", name: "British Indian Ocean Territory", code: "+246", minDigits: 7, maxDigits: 7 },
  { iso: "VG", name: "British Virgin Islands", code: "+1284", minDigits: 7, maxDigits: 7 },
  { iso: "BN", name: "Brunei", code: "+673", minDigits: 7, maxDigits: 7 },
  { iso: "BG", name: "Bulgaria", code: "+359", minDigits: 8, maxDigits: 9 },
  { iso: "BF", name: "Burkina Faso", code: "+226", minDigits: 8, maxDigits: 8 },
  { iso: "BI", name: "Burundi", code: "+257", minDigits: 8, maxDigits: 8 },
  { iso: "KH", name: "Cambodia", code: "+855", minDigits: 8, maxDigits: 9 },
  { iso: "CM", name: "Cameroon", code: "+237", minDigits: 9, maxDigits: 9 },
  { iso: "CA", name: "Canada", code: "+1", minDigits: 10, maxDigits: 10 },
  { iso: "CV", name: "Cape Verde", code: "+238", minDigits: 7, maxDigits: 7 },
  { iso: "KY", name: "Cayman Islands", code: "+1345", minDigits: 7, maxDigits: 7 },
  { iso: "CF", name: "Central African Republic", code: "+236", minDigits: 8, maxDigits: 8 },
  { iso: "TD", name: "Chad", code: "+235", minDigits: 8, maxDigits: 8 },
  { iso: "CL", name: "Chile", code: "+56", minDigits: 9, maxDigits: 9 },
  { iso: "CN", name: "China", code: "+86", minDigits: 11, maxDigits: 11 },
  { iso: "CX", name: "Christmas Island", code: "+61", minDigits: 9, maxDigits: 9 },
  { iso: "CC", name: "Cocos Islands", code: "+61", minDigits: 9, maxDigits: 9 },
  { iso: "CO", name: "Colombia", code: "+57", minDigits: 10, maxDigits: 10 },
  { iso: "KM", name: "Comoros", code: "+269", minDigits: 7, maxDigits: 7 },
  { iso: "CG", name: "Congo", code: "+242", minDigits: 9, maxDigits: 9 },
  { iso: "CD", name: "Congo (DRC)", code: "+243", minDigits: 9, maxDigits: 9 },
  { iso: "CK", name: "Cook Islands", code: "+682", minDigits: 5, maxDigits: 5 },
  { iso: "CR", name: "Costa Rica", code: "+506", minDigits: 8, maxDigits: 8 },
  { iso: "HR", name: "Croatia", code: "+385", minDigits: 8, maxDigits: 9 },
  { iso: "CU", name: "Cuba", code: "+53", minDigits: 8, maxDigits: 8 },
  { iso: "CW", name: "Curacao", code: "+599", minDigits: 7, maxDigits: 8 },
  { iso: "CY", name: "Cyprus", code: "+357", minDigits: 8, maxDigits: 8 },
  { iso: "CZ", name: "Czech Republic", code: "+420", minDigits: 9, maxDigits: 9 },
  { iso: "DK", name: "Denmark", code: "+45", minDigits: 8, maxDigits: 8 },
  { iso: "DJ", name: "Djibouti", code: "+253", minDigits: 8, maxDigits: 8 },
  { iso: "DM", name: "Dominica", code: "+1767", minDigits: 7, maxDigits: 7 },
  { iso: "DO", name: "Dominican Republic", code: "+1809", minDigits: 7, maxDigits: 7 },
  { iso: "EC", name: "Ecuador", code: "+593", minDigits: 9, maxDigits: 9 },
  { iso: "EG", name: "Egypt", code: "+20", minDigits: 10, maxDigits: 10 },
  { iso: "SV", name: "El Salvador", code: "+503", minDigits: 8, maxDigits: 8 },
  { iso: "GQ", name: "Equatorial Guinea", code: "+240", minDigits: 9, maxDigits: 9 },
  { iso: "ER", name: "Eritrea", code: "+291", minDigits: 7, maxDigits: 7 },
  { iso: "EE", name: "Estonia", code: "+372", minDigits: 7, maxDigits: 8 },
  { iso: "SZ", name: "Eswatini", code: "+268", minDigits: 8, maxDigits: 8 },
  { iso: "ET", name: "Ethiopia", code: "+251", minDigits: 9, maxDigits: 9 },
  { iso: "FK", name: "Falkland Islands", code: "+500", minDigits: 5, maxDigits: 5 },
  { iso: "FO", name: "Faroe Islands", code: "+298", minDigits: 6, maxDigits: 6 },
  { iso: "FJ", name: "Fiji", code: "+679", minDigits: 7, maxDigits: 7 },
  { iso: "FI", name: "Finland", code: "+358", minDigits: 7, maxDigits: 11 },
  { iso: "FR", name: "France", code: "+33", minDigits: 9, maxDigits: 9 },
  { iso: "GF", name: "French Guiana", code: "+594", minDigits: 9, maxDigits: 9 },
  { iso: "PF", name: "French Polynesia", code: "+689", minDigits: 6, maxDigits: 8 },
  { iso: "GA", name: "Gabon", code: "+241", minDigits: 7, maxDigits: 8 },
  { iso: "GM", name: "Gambia", code: "+220", minDigits: 7, maxDigits: 7 },
  { iso: "GE", name: "Georgia", code: "+995", minDigits: 9, maxDigits: 9 },
  { iso: "DE", name: "Germany", code: "+49", minDigits: 7, maxDigits: 12 },
  { iso: "GH", name: "Ghana", code: "+233", minDigits: 9, maxDigits: 9 },
  { iso: "GI", name: "Gibraltar", code: "+350", minDigits: 8, maxDigits: 8 },
  { iso: "GR", name: "Greece", code: "+30", minDigits: 10, maxDigits: 10 },
  { iso: "GL", name: "Greenland", code: "+299", minDigits: 6, maxDigits: 6 },
  { iso: "GD", name: "Grenada", code: "+1473", minDigits: 7, maxDigits: 7 },
  { iso: "GP", name: "Guadeloupe", code: "+590", minDigits: 9, maxDigits: 9 },
  { iso: "GU", name: "Guam", code: "+1671", minDigits: 7, maxDigits: 7 },
  { iso: "GT", name: "Guatemala", code: "+502", minDigits: 8, maxDigits: 8 },
  { iso: "GG", name: "Guernsey", code: "+44", minDigits: 10, maxDigits: 10 },
  { iso: "GN", name: "Guinea", code: "+224", minDigits: 9, maxDigits: 9 },
  { iso: "GW", name: "Guinea-Bissau", code: "+245", minDigits: 7, maxDigits: 9 },
  { iso: "GY", name: "Guyana", code: "+592", minDigits: 7, maxDigits: 7 },
  { iso: "HT", name: "Haiti", code: "+509", minDigits: 8, maxDigits: 8 },
  { iso: "HN", name: "Honduras", code: "+504", minDigits: 8, maxDigits: 8 },
  { iso: "HK", name: "Hong Kong", code: "+852", minDigits: 8, maxDigits: 8 },
  { iso: "HU", name: "Hungary", code: "+36", minDigits: 8, maxDigits: 9 },
  { iso: "IS", name: "Iceland", code: "+354", minDigits: 7, maxDigits: 7 },
  { iso: "ID", name: "Indonesia", code: "+62", minDigits: 9, maxDigits: 12 },
  { iso: "IR", name: "Iran", code: "+98", minDigits: 10, maxDigits: 10 },
  { iso: "IQ", name: "Iraq", code: "+964", minDigits: 10, maxDigits: 10 },
  { iso: "IE", name: "Ireland", code: "+353", minDigits: 9, maxDigits: 9 },
  { iso: "IM", name: "Isle of Man", code: "+44", minDigits: 10, maxDigits: 10 },
  { iso: "IL", name: "Israel", code: "+972", minDigits: 9, maxDigits: 9 },
  { iso: "IT", name: "Italy", code: "+39", minDigits: 9, maxDigits: 11 },
  { iso: "CI", name: "Ivory Coast", code: "+225", minDigits: 10, maxDigits: 10 },
  { iso: "JM", name: "Jamaica", code: "+1876", minDigits: 7, maxDigits: 7 },
  { iso: "JP", name: "Japan", code: "+81", minDigits: 10, maxDigits: 10 },
  { iso: "JE", name: "Jersey", code: "+44", minDigits: 10, maxDigits: 10 },
  { iso: "JO", name: "Jordan", code: "+962", minDigits: 9, maxDigits: 9 },
  { iso: "KZ", name: "Kazakhstan", code: "+7", minDigits: 10, maxDigits: 10 },
  { iso: "KE", name: "Kenya", code: "+254", minDigits: 9, maxDigits: 9 },
  { iso: "KI", name: "Kiribati", code: "+686", minDigits: 5, maxDigits: 8 },
  { iso: "XK", name: "Kosovo", code: "+383", minDigits: 8, maxDigits: 8 },
  { iso: "KW", name: "Kuwait", code: "+965", minDigits: 8, maxDigits: 8 },
  { iso: "KG", name: "Kyrgyzstan", code: "+996", minDigits: 9, maxDigits: 9 },
  { iso: "LA", name: "Laos", code: "+856", minDigits: 8, maxDigits: 10 },
  { iso: "LV", name: "Latvia", code: "+371", minDigits: 8, maxDigits: 8 },
  { iso: "LB", name: "Lebanon", code: "+961", minDigits: 7, maxDigits: 8 },
  { iso: "LS", name: "Lesotho", code: "+266", minDigits: 8, maxDigits: 8 },
  { iso: "LR", name: "Liberia", code: "+231", minDigits: 7, maxDigits: 9 },
  { iso: "LY", name: "Libya", code: "+218", minDigits: 9, maxDigits: 10 },
  { iso: "LI", name: "Liechtenstein", code: "+423", minDigits: 7, maxDigits: 9 },
  { iso: "LT", name: "Lithuania", code: "+370", minDigits: 8, maxDigits: 8 },
  { iso: "LU", name: "Luxembourg", code: "+352", minDigits: 8, maxDigits: 11 },
  { iso: "MO", name: "Macau", code: "+853", minDigits: 8, maxDigits: 8 },
  { iso: "MG", name: "Madagascar", code: "+261", minDigits: 9, maxDigits: 9 },
  { iso: "MW", name: "Malawi", code: "+265", minDigits: 8, maxDigits: 9 },
  { iso: "MY", name: "Malaysia", code: "+60", minDigits: 9, maxDigits: 10 },
  { iso: "MV", name: "Maldives", code: "+960", minDigits: 7, maxDigits: 7 },
  { iso: "ML", name: "Mali", code: "+223", minDigits: 8, maxDigits: 8 },
  { iso: "MT", name: "Malta", code: "+356", minDigits: 8, maxDigits: 8 },
  { iso: "MH", name: "Marshall Islands", code: "+692", minDigits: 7, maxDigits: 7 },
  { iso: "MQ", name: "Martinique", code: "+596", minDigits: 9, maxDigits: 9 },
  { iso: "MR", name: "Mauritania", code: "+222", minDigits: 8, maxDigits: 8 },
  { iso: "MU", name: "Mauritius", code: "+230", minDigits: 7, maxDigits: 8 },
  { iso: "YT", name: "Mayotte", code: "+262", minDigits: 9, maxDigits: 9 },
  { iso: "MX", name: "Mexico", code: "+52", minDigits: 10, maxDigits: 10 },
  { iso: "FM", name: "Micronesia", code: "+691", minDigits: 7, maxDigits: 7 },
  { iso: "MD", name: "Moldova", code: "+373", minDigits: 8, maxDigits: 8 },
  { iso: "MC", name: "Monaco", code: "+377", minDigits: 8, maxDigits: 9 },
  { iso: "MN", name: "Mongolia", code: "+976", minDigits: 8, maxDigits: 8 },
  { iso: "ME", name: "Montenegro", code: "+382", minDigits: 8, maxDigits: 9 },
  { iso: "MS", name: "Montserrat", code: "+1664", minDigits: 7, maxDigits: 7 },
  { iso: "MA", name: "Morocco", code: "+212", minDigits: 9, maxDigits: 9 },
  { iso: "MZ", name: "Mozambique", code: "+258", minDigits: 9, maxDigits: 9 },
  { iso: "MM", name: "Myanmar", code: "+95", minDigits: 7, maxDigits: 10 },
  { iso: "NA", name: "Namibia", code: "+264", minDigits: 8, maxDigits: 9 },
  { iso: "NR", name: "Nauru", code: "+674", minDigits: 7, maxDigits: 7 },
  { iso: "NP", name: "Nepal", code: "+977", minDigits: 10, maxDigits: 10 },
  { iso: "NL", name: "Netherlands", code: "+31", minDigits: 9, maxDigits: 9 },
  { iso: "NC", name: "New Caledonia", code: "+687", minDigits: 6, maxDigits: 6 },
  { iso: "NZ", name: "New Zealand", code: "+64", minDigits: 8, maxDigits: 10 },
  { iso: "NI", name: "Nicaragua", code: "+505", minDigits: 8, maxDigits: 8 },
  { iso: "NE", name: "Niger", code: "+227", minDigits: 8, maxDigits: 8 },
  { iso: "NG", name: "Nigeria", code: "+234", minDigits: 10, maxDigits: 10 },
  { iso: "NU", name: "Niue", code: "+683", minDigits: 4, maxDigits: 4 },
  { iso: "KP", name: "North Korea", code: "+850", minDigits: 8, maxDigits: 10 },
  { iso: "MK", name: "North Macedonia", code: "+389", minDigits: 8, maxDigits: 8 },
  { iso: "MP", name: "Northern Mariana Islands", code: "+1670", minDigits: 7, maxDigits: 7 },
  { iso: "NO", name: "Norway", code: "+47", minDigits: 8, maxDigits: 8 },
  { iso: "OM", name: "Oman", code: "+968", minDigits: 8, maxDigits: 8 },
  { iso: "PK", name: "Pakistan", code: "+92", minDigits: 10, maxDigits: 10 },
  { iso: "PW", name: "Palau", code: "+680", minDigits: 7, maxDigits: 7 },
  { iso: "PS", name: "Palestine", code: "+970", minDigits: 9, maxDigits: 9 },
  { iso: "PA", name: "Panama", code: "+507", minDigits: 7, maxDigits: 8 },
  { iso: "PG", name: "Papua New Guinea", code: "+675", minDigits: 8, maxDigits: 8 },
  { iso: "PY", name: "Paraguay", code: "+595", minDigits: 9, maxDigits: 9 },
  { iso: "PE", name: "Peru", code: "+51", minDigits: 9, maxDigits: 9 },
  { iso: "PH", name: "Philippines", code: "+63", minDigits: 10, maxDigits: 10 },
  { iso: "PL", name: "Poland", code: "+48", minDigits: 9, maxDigits: 9 },
  { iso: "PT", name: "Portugal", code: "+351", minDigits: 9, maxDigits: 9 },
  { iso: "PR", name: "Puerto Rico", code: "+1787", minDigits: 7, maxDigits: 7 },
  { iso: "QA", name: "Qatar", code: "+974", minDigits: 8, maxDigits: 8 },
  { iso: "RE", name: "Reunion", code: "+262", minDigits: 9, maxDigits: 9 },
  { iso: "RO", name: "Romania", code: "+40", minDigits: 9, maxDigits: 9 },
  { iso: "RU", name: "Russia", code: "+7", minDigits: 10, maxDigits: 10 },
  { iso: "RW", name: "Rwanda", code: "+250", minDigits: 9, maxDigits: 9 },
  { iso: "KN", name: "Saint Kitts and Nevis", code: "+1869", minDigits: 7, maxDigits: 7 },
  { iso: "LC", name: "Saint Lucia", code: "+1758", minDigits: 7, maxDigits: 7 },
  { iso: "VC", name: "Saint Vincent and the Grenadines", code: "+1784", minDigits: 7, maxDigits: 7 },
  { iso: "WS", name: "Samoa", code: "+685", minDigits: 5, maxDigits: 7 },
  { iso: "SM", name: "San Marino", code: "+378", minDigits: 6, maxDigits: 10 },
  { iso: "ST", name: "Sao Tome and Principe", code: "+239", minDigits: 7, maxDigits: 7 },
  { iso: "SA", name: "Saudi Arabia", code: "+966", minDigits: 9, maxDigits: 9 },
  { iso: "SN", name: "Senegal", code: "+221", minDigits: 9, maxDigits: 9 },
  { iso: "RS", name: "Serbia", code: "+381", minDigits: 8, maxDigits: 9 },
  { iso: "SC", name: "Seychelles", code: "+248", minDigits: 7, maxDigits: 7 },
  { iso: "SL", name: "Sierra Leone", code: "+232", minDigits: 8, maxDigits: 8 },
  { iso: "SG", name: "Singapore", code: "+65", minDigits: 8, maxDigits: 8 },
  { iso: "SX", name: "Sint Maarten", code: "+1721", minDigits: 7, maxDigits: 7 },
  { iso: "SK", name: "Slovakia", code: "+421", minDigits: 9, maxDigits: 9 },
  { iso: "SI", name: "Slovenia", code: "+386", minDigits: 8, maxDigits: 8 },
  { iso: "SB", name: "Solomon Islands", code: "+677", minDigits: 5, maxDigits: 7 },
  { iso: "SO", name: "Somalia", code: "+252", minDigits: 7, maxDigits: 9 },
  { iso: "ZA", name: "South Africa", code: "+27", minDigits: 9, maxDigits: 9 },
  { iso: "KR", name: "South Korea", code: "+82", minDigits: 9, maxDigits: 11 },
  { iso: "SS", name: "South Sudan", code: "+211", minDigits: 9, maxDigits: 9 },
  { iso: "ES", name: "Spain", code: "+34", minDigits: 9, maxDigits: 9 },
  { iso: "LK", name: "Sri Lanka", code: "+94", minDigits: 9, maxDigits: 9 },
  { iso: "SD", name: "Sudan", code: "+249", minDigits: 9, maxDigits: 9 },
  { iso: "SR", name: "Suriname", code: "+597", minDigits: 6, maxDigits: 7 },
  { iso: "SE", name: "Sweden", code: "+46", minDigits: 7, maxDigits: 10 },
  { iso: "CH", name: "Switzerland", code: "+41", minDigits: 9, maxDigits: 9 },
  { iso: "SY", name: "Syria", code: "+963", minDigits: 9, maxDigits: 9 },
  { iso: "TW", name: "Taiwan", code: "+886", minDigits: 9, maxDigits: 9 },
  { iso: "TJ", name: "Tajikistan", code: "+992", minDigits: 9, maxDigits: 9 },
  { iso: "TZ", name: "Tanzania", code: "+255", minDigits: 9, maxDigits: 9 },
  { iso: "TH", name: "Thailand", code: "+66", minDigits: 9, maxDigits: 9 },
  { iso: "TL", name: "Timor-Leste", code: "+670", minDigits: 7, maxDigits: 8 },
  { iso: "TG", name: "Togo", code: "+228", minDigits: 8, maxDigits: 8 },
  { iso: "TO", name: "Tonga", code: "+676", minDigits: 5, maxDigits: 7 },
  { iso: "TT", name: "Trinidad and Tobago", code: "+1868", minDigits: 7, maxDigits: 7 },
  { iso: "TN", name: "Tunisia", code: "+216", minDigits: 8, maxDigits: 8 },
  { iso: "TR", name: "Turkey", code: "+90", minDigits: 10, maxDigits: 10 },
  { iso: "TM", name: "Turkmenistan", code: "+993", minDigits: 8, maxDigits: 8 },
  { iso: "TC", name: "Turks and Caicos Islands", code: "+1649", minDigits: 7, maxDigits: 7 },
  { iso: "TV", name: "Tuvalu", code: "+688", minDigits: 5, maxDigits: 6 },
  { iso: "UG", name: "Uganda", code: "+256", minDigits: 9, maxDigits: 9 },
  { iso: "UA", name: "Ukraine", code: "+380", minDigits: 9, maxDigits: 9 },
  { iso: "AE", name: "United Arab Emirates", code: "+971", minDigits: 9, maxDigits: 9 },
  { iso: "GB", name: "United Kingdom", code: "+44", minDigits: 10, maxDigits: 10 },
  { iso: "US", name: "United States", code: "+1", minDigits: 10, maxDigits: 10 },
  { iso: "UY", name: "Uruguay", code: "+598", minDigits: 8, maxDigits: 8 },
  { iso: "UZ", name: "Uzbekistan", code: "+998", minDigits: 9, maxDigits: 9 },
  { iso: "VU", name: "Vanuatu", code: "+678", minDigits: 5, maxDigits: 7 },
  { iso: "VA", name: "Vatican City", code: "+379", minDigits: 6, maxDigits: 10 },
  { iso: "VE", name: "Venezuela", code: "+58", minDigits: 10, maxDigits: 10 },
  { iso: "VN", name: "Vietnam", code: "+84", minDigits: 9, maxDigits: 10 },
  { iso: "VI", name: "US Virgin Islands", code: "+1340", minDigits: 7, maxDigits: 7 },
  { iso: "YE", name: "Yemen", code: "+967", minDigits: 9, maxDigits: 9 },
  { iso: "ZM", name: "Zambia", code: "+260", minDigits: 9, maxDigits: 9 },
  { iso: "ZW", name: "Zimbabwe", code: "+263", minDigits: 9, maxDigits: 9 },
];

// Backward-compatible lookup map keyed by dial code
export const COUNTRY_RULES: Record<string, { label: string; digits: number }> =
  Object.fromEntries(
    COUNTRY_PHONE_CODES.map((c) => [
      c.code,
      { label: `${c.code} (${c.iso})`, digits: c.maxDigits },
    ])
  );

export function getCountryPhoneRule(countryCode: string): CountryPhoneRule {
  const code = String(countryCode || "+91").trim() || "+91";
  return (
    COUNTRY_PHONE_CODES.find((c) => c.code === code) || {
      iso: "INTL",
      name: "International",
      code,
      minDigits: 6,
      maxDigits: 15,
    }
  );
}

/**
 * Validates mobile/WhatsApp numbers cleanly against country code rules.
 * Indian (+91) numbers must be exactly 10 digits starting with 6, 7, 8, or 9.
 */
export function validatePhoneNumber(
  countryCode: string,
  rawMobile: string,
  required = false
): string {
  const digits = String(rawMobile || "").replace(/\D/g, "");
  if (!digits) {
    return required ? "Mobile number is required." : "";
  }

  const rule = getCountryPhoneRule(countryCode);
  if (digits.length < rule.minDigits || digits.length > rule.maxDigits) {
    return rule.minDigits === rule.maxDigits
      ? `Must be ${rule.minDigits} digits for ${rule.code} (${rule.name}).`
      : `Must be ${rule.minDigits}–${rule.maxDigits} digits for ${rule.code} (${rule.name}).`;
  }

  if (rule.code === "+91" && !/^[6-9]\d{9}$/.test(digits)) {
    return "Indian number must be 10 digits starting with 6, 7, 8, or 9.";
  }

  if (rule.startsWith && !rule.startsWith.test(digits)) {
    return `Enter a valid ${rule.name} (${rule.code}) number.`;
  }

  if (/^0+$/.test(digits)) {
    return "Enter a valid phone number.";
  }

  return "";
}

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
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const triggerBtnRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();

  const rule = getCountryPhoneRule(countryCode || "+91");
  const liveValidationMsg = mobileNo ? validatePhoneNumber(rule.code, mobileNo, false) : "";
  const errorMsg = error || liveValidationMsg;

  const filteredCountries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRY_PHONE_CODES;
    return COUNTRY_PHONE_CODES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.includes(q) ||
        c.iso.toLowerCase().includes(q)
    );
  }, [query]);

  const closeDropdown = () => {
    setOpen(false);
    setQuery("");
  };

  return (
    <div data-field={dataField} className="space-y-1.5 min-w-0 relative">
      <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>
      <div className="flex gap-2 min-w-0">
        <button
          ref={triggerBtnRef}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          onClick={() => {
            setOpen((prev) => !prev);
            setQuery("");
          }}
          className="w-24 sm:w-28 shrink-0 h-10 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#111] px-2 text-xs font-medium text-slate-800 dark:text-zinc-100 focus:border-blue-600 focus:outline-none cursor-pointer flex items-center justify-between gap-1"
          title={`${rule.name} (${rule.code})`}
        >
          <span className="truncate">
            {rule.code} ({rule.iso})
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
        </button>

        <input
          type="text"
          inputMode="numeric"
          maxLength={rule.maxDigits}
          value={mobileNo}
          onChange={(e) =>
            onNumberChange(e.target.value.replace(/\D/g, "").slice(0, rule.maxDigits))
          }
          placeholder={
            rule.minDigits === rule.maxDigits
              ? `${rule.maxDigits}-digit number`
              : `${rule.minDigits}–${rule.maxDigits} digits`
          }
          aria-invalid={Boolean(errorMsg)}
          className={`flex-1 min-w-0 h-10 rounded-lg border bg-white px-3 text-sm focus:outline-none focus:ring-2 transition ${
            errorMsg
              ? "border-rose-500 ring-2 ring-rose-500/20 focus:border-rose-600 focus:ring-rose-500/20"
              : "border-slate-300 focus:border-blue-600 focus:ring-blue-600/20"
          }`}
        />
      </div>

      <FloatingMenuPortal
        open={open}
        anchorRef={triggerBtnRef}
        onClose={closeDropdown}
        matchAnchorWidth={false}
        minWidth={256}
        maxWidth={300}
        className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141414] shadow-xl p-2 space-y-1.5"
      >
        <div id={listboxId} role="listbox" className="space-y-1.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute left-2.5 top-2.5" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search country or +code..."
              className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-[#1a1a1a] pl-8 pr-2.5 py-1.5 text-xs text-slate-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-[#111] focus:border-blue-500 outline-none"
            />
          </div>
          <div className="max-h-52 overflow-y-auto divide-y divide-slate-50 dark:divide-zinc-800/70">
            {filteredCountries.length === 0 ? (
              <p className="px-2 py-2 text-xs text-slate-400 dark:text-zinc-500">No country found</p>
            ) : (
              filteredCountries.map((c) => {
                const isSelected = rule.code === c.code && rule.iso === c.iso;
                return (
                  <button
                    key={`${c.iso}-${c.code}`}
                    type="button"
                    onClick={() => {
                      if (c.code !== countryCode) {
                        onCountryChange(c.code);
                        onNumberChange("");
                      }
                      setOpen(false);
                      setQuery("");
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? "bg-blue-50 dark:bg-blue-950/60 font-semibold text-blue-700 dark:text-blue-300"
                        : "text-slate-700 dark:text-zinc-200 hover:bg-blue-50/60 dark:hover:bg-zinc-800/70"
                    }`}
                  >
                    <span className="truncate">
                      {c.name} <span className="text-slate-400 dark:text-zinc-500">({c.code})</span>
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </FloatingMenuPortal>

      {errorMsg && (
        <p className="text-[11px] font-medium text-rose-600">{errorMsg}</p>
      )}
    </div>
  );
}
