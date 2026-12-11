import type { LucideIcon } from 'lucide-react'
import {
  ArrowRightLeft,
  Bandage,
  Brain,
  CalendarDays,
  Clock,
  Construction,
  Droplets,
  Eye,
  Frown,
  Hand,
  HandCoins,
  HardHat,
  HeartHandshake,
  HeartPulse,
  IndianRupee,
  Landmark,
  Pill,
  Scale,
  Scissors,
  ShieldCheck,
  Stethoscope,
  Sun,
  Syringe,
  Tablets,
  Thermometer,
  Toilet,
  TriangleAlert,
  Wallet,
  Wheat,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react'
import type { GuideIcon } from '../data/scenarioTypes'

const GUIDE_ICONS: Record<GuideIcon, LucideIcon> = {
  helmet: HardHat,
  scaffold: Construction,
  zap: Zap,
  wrench: Wrench,
  fall: TriangleAlert,
  gloves: Hand,
  harness: ShieldCheck,
  mask: Wind,
  heat: Sun,
  fever: Thermometer,
  stomach: HeartPulse,
  vomit: Frown,
  cut: Bandage,
  dizzy: Brain,
  clinic: Stethoscope,
  pill: Pill,
  toilet: Toilet,
  eye: Eye,
  dose: Tablets,
  water: Droplets,
  medicine: Syringe,
  thanks: HeartHandshake,
  wage: IndianRupee,
  overtime: Clock,
  advance: HandCoins,
  wallet: Wallet,
  ration: Wheat,
  short: Scale,
  deduct: Scissors,
  leave: CalendarDays,
  transfer: ArrowRightLeft,
  bank: Landmark,
}

export function GuideIconView({
  name,
  size = 24,
  strokeWidth = 2.1,
}: {
  name: GuideIcon
  size?: number
  strokeWidth?: number
}) {
  const Component = GUIDE_ICONS[name]
  return <Component size={size} strokeWidth={strokeWidth} aria-hidden="true" />
}

export function FaceToFaceIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="face-to-face-icon"
    >
      <g className="ftf-person ftf-person-a">
        <circle cx="6.4" cy="7.9" r="2.2" />
        <path d="M2.1 18.4c0-2.9 1.9-4.7 4.3-4.7s4.3 1.8 4.3 4.7" />
      </g>
      <g className="ftf-person ftf-person-b">
        <circle cx="17.6" cy="7.9" r="2.2" />
        <path d="M21.9 18.4c0-2.9-1.9-4.7-4.3-4.7s-4.3 1.8-4.3 4.7" />
      </g>
      <g className="ftf-swap">
        <path d="M9.3 12.4h5.4" />
        <path d="M9.3 12.4l1.5-1.4M9.3 12.4l1.5 1.4" />
        <path d="M14.7 12.4l-1.5-1.4M14.7 12.4l-1.5 1.4" />
      </g>
    </svg>
  )
}

export function VaniSetuLogo({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className="brand-logo"
    >
      <rect width="48" height="48" rx="12" fill="#171512" />
      <path
        d="M24 10.5c4.3 0 7.8 3.5 7.8 7.8v5.2c0 4.3-3.5 7.8-7.8 7.8s-7.8-3.5-7.8-7.8v-5.2c0-4.3 3.5-7.8 7.8-7.8Z"
        fill="#F59E0B"
      />
      <path
        d="M12 24.5a12 12 0 0 0 24 0"
        stroke="#14B8A6"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path d="M24 36.5v4.5" stroke="#14B8A6" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  )
}
