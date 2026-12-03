import { PaymentMethodId } from '../../types/tunza';

export function MtnMomoBadge({ className = 'h-7 w-11' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 40"
      fill="none"
      aria-label="MTN Mobile Money"
      className={`${className} shrink-0 rounded-md`}
    >
      <rect width="64" height="40" rx="6" fill="#FFCC00" />
      <ellipse cx="32" cy="20" rx="24" ry="13" stroke="#111111" strokeWidth="2.2" />
      <text
        x="32"
        y="24"
        textAnchor="middle"
        fill="#111111"
        fontSize="11.5"
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
        letterSpacing="0.04em"
      >
        MoMo
      </text>
    </svg>
  );
}

export function AirtelMoneyBadge({ className = 'h-7 w-11' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 40"
      fill="none"
      aria-label="Airtel Money"
      className={`${className} shrink-0 rounded-md`}
    >
      <rect width="64" height="40" rx="6" fill="#ED1C24" />
      <path
        d="M19 23.5c2.2-5.4 7.7-9.5 13.8-9.5 3.7 0 6.5 1.8 6.5 4.4 0 2.7-2.8 4.4-6.3 4.4-2.8 0-4.9-1.1-6.5-2.7"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <text
        x="32"
        y="33.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="8.5"
        fontWeight="700"
        fontFamily="system-ui, -apple-system, sans-serif"
        letterSpacing="0.03em"
      >
        airtel
      </text>
    </svg>
  );
}

export function MpesaBadge({ className = 'h-7 w-11' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 40"
      fill="none"
      aria-label="M-Pesa"
      className={`${className} shrink-0 rounded-md`}
    >
      <rect width="64" height="40" rx="6" fill="#00A651" />
      <rect x="7" y="13" width="50" height="14" rx="3" fill="#FFFFFF" fillOpacity="0.16" />
      <text
        x="32"
        y="23.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="10.5"
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
        letterSpacing="0.03em"
      >
        M-PESA
      </text>
    </svg>
  );
}

export function TigoPesaBadge({ className = 'h-7 w-11' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 40"
      fill="none"
      aria-label="Tigo Pesa"
      className={`${className} shrink-0 rounded-md`}
    >
      <rect width="64" height="40" rx="6" fill="#00377B" />
      <circle cx="15" cy="14" r="3" fill="#00B5E2" />
      <text
        x="34"
        y="24"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="11"
        fontWeight="700"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        tigo
      </text>
    </svg>
  );
}

export function HaloPesaBadge({ className = 'h-7 w-11' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 40"
      fill="none"
      aria-label="HaloPesa"
      className={`${className} shrink-0 rounded-md`}
    >
      <rect width="64" height="40" rx="6" fill="#FF6B00" />
      <text
        x="32"
        y="23.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="10"
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        HaloPesa
      </text>
    </svg>
  );
}

export function VisaBadge({ className = 'h-7 w-11' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 40"
      fill="none"
      aria-label="Visa"
      className={`${className} shrink-0 rounded-md border border-[#E5E5E5] dark:border-[#2E2E32]`}
    >
      <rect width="64" height="40" rx="6" fill="#FFFFFF" />
      <text
        x="32"
        y="24.5"
        textAnchor="middle"
        fill="#1A1F71"
        fontSize="14"
        fontWeight="900"
        fontStyle="italic"
        fontFamily="system-ui, -apple-system, sans-serif"
        letterSpacing="0.04em"
      >
        VISA
      </text>
    </svg>
  );
}

export function MastercardBadge({ className = 'h-7 w-11' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 40"
      fill="none"
      aria-label="Mastercard"
      className={`${className} shrink-0 rounded-md border border-[#E5E5E5] dark:border-[#2E2E32]`}
    >
      <rect width="64" height="40" rx="6" fill="#141416" />
      <circle cx="26" cy="20" r="9.5" fill="#EB001B" />
      <circle cx="38" cy="20" r="9.5" fill="#F79E1B" fillOpacity="0.92" />
    </svg>
  );
}

export function FlutterwaveMark({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M3 14.5c3.4-3.8 7.6-6.2 12.6-7.1l5.4-1c-2.8 3.7-6.4 6.1-10.8 7.3L3 14.5Z"
        fill="#F5A623"
      />
      <path
        d="M3 18.8c3.6-2.9 7.8-4.5 12.6-4.9l4.2-.3c-2.9 3-6.7 4.7-11.2 5.2L3 18.8Z"
        fill="#00AB4E"
      />
    </svg>
  );
}

export function PaymentMethodBrandIcons({ method }: { method: PaymentMethodId }) {
  switch (method) {
    case 'mtn_momo':
      return <MtnMomoBadge />;
    case 'airtel_money':
      return <AirtelMoneyBadge />;
    case 'mpesa':
      return <MpesaBadge />;
    case 'tigo_pesa':
      return <TigoPesaBadge />;
    case 'halopesa':
      return <HaloPesaBadge />;
    case 'card':
      return (
        <div className="inline-flex items-center gap-1.5 shrink-0">
          <VisaBadge />
          <MastercardBadge />
        </div>
      );
  }
}
