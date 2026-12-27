import type { ReactNode } from "react";
import type { BucketId } from "@/lib/types";

/** One hand-drawn set: 24px grid, 1.6px line, with one soft filled shape each. */
const draw = (soft: ReactNode, line: ReactNode) => function Icon({ className = "size-6" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <g fill="currentColor" stroke="none" opacity="0.18">{soft}</g>{line}
    </svg>
  );
};
export const BankIcon = draw(<path d="M12 3 3.500 8h17z" />, <path d="M12 3 3.500 8h17zM6 11v6M10 11v6M14 11v6M18 11v6M4 20.500h16" />);
export const SavingsIcon = draw(<path d="M5 9h14v10.500H5z" />, <path d="M5 9h14v10.500H5zM8 9V6.500a4 4 0 0 1 8 0V9M12 13v2.500" />);
export const FundIcon = draw(<path d="M4 20V13h4v7zM10 20V9h4v11zM16 20V5h4v15z" />, <path d="M4 20v-7h4v7M10 20V9h4v11M16 20V5h4v15M2.500 20h19" />);
export const CryptoIcon = draw(<path d="m12 2.500 8.200 4.750v9.500L12 21.500l-8.200-4.750v-9.500z" />, <path d="m12 2.500 8.200 4.750v9.500L12 21.500l-8.200-4.750v-9.500zM9.500 9h5M9.500 12h5M9.500 15h5" />);
export const InsuranceIcon = draw(<path d="M12 3.500A9 9 0 0 0 3 12.500h18a9 9 0 0 0-9-9z" />, <path d="M12 2.500v1M3 12.500a9 9 0 0 1 18 0zM12 12.500V19a2 2 0 0 0 4 0" />);
export const GoldIcon = draw(<path d="M8 11h8l2 6H6z" />, <path d="M9 5.500h6l1.500 5.500h-9zM4.500 13h6l1.500 6H3zM13.500 13h6l1.500 6h-9z" />);
export const RetireIcon = draw(<circle cx="12" cy="13" r="5" />, <path d="M2.500 19.500h19M7 13a5 5 0 0 1 10 0M12 3.500v2M4.500 7l1.500 1.500M19.500 7 18 8.500M2.500 13H4M20 13h1.500M5 16.500h14" />);

export const BUCKET_ICONS: Record<BucketId, typeof BankIcon> = { bank: BankIcon, mutualFund: FundIcon, crypto: CryptoIcon, insurance: InsuranceIcon, other: RetireIcon };

/** The brand mark: bars, and the caution line across them. */
export const Mark = ({ className = "size-9" }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 32 32" className={className}>
    <rect width="32" height="32" rx="8" fill="var(--primary)" />
    <path d="M7 21h5v4H7zM13.500 15h5v10h-5zM20 8h5v17h-5z" fill="var(--primary-foreground)" />
    <path d="M5 12.500h22" stroke="var(--caution)" strokeWidth="2" strokeDasharray="3 2" />
  </svg>
);
