// The only place icons are imported. Icons are Lucide icons, referenced by their
// Lucide name in kebab-case (the same name renders the same icon anywhere the
// library is used). Add an icon here before using it.
import type { Component } from 'svelte';
import Calendar from '@lucide/svelte/icons/calendar';
import ChartColumn from '@lucide/svelte/icons/chart-column';
import Tags from '@lucide/svelte/icons/tags';
import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
import Award from '@lucide/svelte/icons/award';
import Bell from '@lucide/svelte/icons/bell';
import Briefcase from '@lucide/svelte/icons/briefcase';
import CarFront from '@lucide/svelte/icons/car-front';
import GripVertical from '@lucide/svelte/icons/grip-vertical';
import ListFilter from '@lucide/svelte/icons/list-filter';
import Check from '@lucide/svelte/icons/check';
import Clock from '@lucide/svelte/icons/clock';
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import ChevronUp from '@lucide/svelte/icons/chevron-up';
import ChevronLeft from '@lucide/svelte/icons/chevron-left';
import ChevronRight from '@lucide/svelte/icons/chevron-right';
import CircleQuestionMark from '@lucide/svelte/icons/circle-question-mark';
import Eye from '@lucide/svelte/icons/eye';
import EyeOff from '@lucide/svelte/icons/eye-off';
import Droplets from '@lucide/svelte/icons/droplets';
import Ellipsis from '@lucide/svelte/icons/ellipsis';
import Gamepad2 from '@lucide/svelte/icons/gamepad-2';
import Gift from '@lucide/svelte/icons/gift';
import GraduationCap from '@lucide/svelte/icons/graduation-cap';
import HeartPulse from '@lucide/svelte/icons/heart-pulse';
import House from '@lucide/svelte/icons/house';
import Landmark from '@lucide/svelte/icons/landmark';
import Lock from '@lucide/svelte/icons/lock';
import List from '@lucide/svelte/icons/list';
import Menu from '@lucide/svelte/icons/menu';
import PiggyBank from '@lucide/svelte/icons/piggy-bank';
import Percent from '@lucide/svelte/icons/percent';
import Pause from '@lucide/svelte/icons/pause';
import Plus from '@lucide/svelte/icons/plus';
import Repeat from '@lucide/svelte/icons/repeat';
import Settings from '@lucide/svelte/icons/settings';
import Shapes from '@lucide/svelte/icons/shapes';
import Shield from '@lucide/svelte/icons/shield';
import ShieldCheck from '@lucide/svelte/icons/shield-check';
import ShoppingBasket from '@lucide/svelte/icons/shopping-basket';
import ShoppingCart from '@lucide/svelte/icons/shopping-cart';
import Smartphone from '@lucide/svelte/icons/smartphone';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import Target from '@lucide/svelte/icons/target';
import Trash from '@lucide/svelte/icons/trash';
import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
import Vault from '@lucide/svelte/icons/vault';
import Wallet from '@lucide/svelte/icons/wallet';
import Undo2 from '@lucide/svelte/icons/undo-2';
import TrendingUp from '@lucide/svelte/icons/trending-up';
import Utensils from '@lucide/svelte/icons/utensils';
import X from '@lucide/svelte/icons/x';
import Zap from '@lucide/svelte/icons/zap';

// Every Lucide icon accepts the same props (size, color, strokeWidth, ...).
type IconComponent = Component<any>;

const registry = {
  award: Award,
  bell: Bell,
  calendar: Calendar,
  briefcase: Briefcase,
  'car-front': CarFront,
  check: Check,
  'list-filter': ListFilter,
  'arrow-up-down': ArrowUpDown,
  'chevron-down': ChevronDown,
  'chevron-up': ChevronUp,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'circle-question-mark': CircleQuestionMark,
  droplets: Droplets,
  eye: Eye,
  'eye-off': EyeOff,
  ellipsis: Ellipsis,
  'gamepad-2': Gamepad2,
  gift: Gift,
  'graduation-cap': GraduationCap,
  'grip-vertical': GripVertical,
  'heart-pulse': HeartPulse,
  house: House,
  landmark: Landmark,
  lock: Lock,
  list: List,
  menu: Menu,
  'chart-column': ChartColumn,
  tags: Tags,
  pause: Pause,
  percent: Percent,
  'piggy-bank': PiggyBank,
  plus: Plus,
  repeat: Repeat,
  settings: Settings,
  shapes: Shapes,
  shield: Shield,
  'shield-check': ShieldCheck,
  'shopping-basket': ShoppingBasket,
  'shopping-cart': ShoppingCart,
  smartphone: Smartphone,
  target: Target,
  clock: Clock,
  'refresh-cw': RefreshCw,
  trash: Trash,
  'trending-up': TrendingUp,
  'triangle-alert': TriangleAlert,
  'undo-2': Undo2,
  vault: Vault,
  wallet: Wallet,
  utensils: Utensils,
  x: X,
  zap: Zap,
} satisfies Record<string, IconComponent>;

/** The Lucide names the app can render. */
export type IconName = keyof typeof registry;

/** Every registered icon name. */
export const ICON_NAMES = Object.keys(registry) as IconName[];

/** The component for a registered icon name. */
export function iconComponent(name: IconName): IconComponent {
  return registry[name];
}
