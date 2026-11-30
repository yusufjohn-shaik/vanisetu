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

export function VaniSetuLogo({ size = 38 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className="brand-logo"
    >
      <rect width="48" height="48" rx="14" fill="#1B2740" />
      <path
        d="M24 9.5c4.6 0 8.3 3.7 8.3 8.3v5.4c0 4.6-3.7 8.3-8.3 8.3s-8.3-3.7-8.3-8.3v-5.4c0-4.6 3.7-8.3 8.3-8.3Z"
        fill="#F59E0B"
      />
      <path
        d="M11.5 24.5a12.5 12.5 0 0 0 25 0"
        stroke="#14B8A6"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path d="M24 37v5" stroke="#14B8A6" strokeWidth="3.6" strokeLinecap="round" />
      <circle cx="34" cy="12" r="2.4" fill="#FDE68A" />
    </svg>
  )
}
