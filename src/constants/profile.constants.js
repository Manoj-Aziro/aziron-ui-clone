import {
  Activity,
  Brain,
  Calendar,
  Clock,
  Eye,
  Heart,
  Shield,
  Smile,
  Users,
  Zap,
} from 'lucide-react';

export const INSURANCE_TAGS = [
  { label: 'Cashless Hospitalization', icon: Shield },
  { label: 'Family Coverage', icon: Users },
  { label: 'Parents Included', icon: Heart },
  { label: '24/7 Support', icon: Clock },
  { label: 'Annual Health Checkup', icon: Activity },
];

export const INSURANCE_STAT_CARDS = [
  {
    title: 'Enrollment Deadline',
    value: 'Jun 15, 2026',
    icon: Calendar,
    iconStyle: { background: 'linear-gradient(135deg, #dc2626 0%, #f97316 100%)' },
  },
  {
    title: 'Estimated Time',
    value: '~ 5 minutes',
    icon: Clock,
    iconStyle: { background: 'linear-gradient(135deg, #2563eb 0%, #3b82f6 100%)' },
  },
  {
    title: 'Coverage Includes',
    value: 'Self + Family Dependents',
    icon: Users,
    iconStyle: { background: 'linear-gradient(135deg, #059669 0%, #16a34a 100%)' },
  },
];

export const POLICY_ASSISTANT_PROMPTS = [
  'What does my policy cover?',
  'How do I add my spouse or children?',
  'What is the premium for my family?',
  'When is the enrollment deadline?',
  'What if I miss the deadline?',
  'How do cashless claims work?',
];

export const POLICY = {
  name: 'HealthFirst Plus Group Mediclaim Policy',
  sumInsured: '₹5,00,000',
  premiumRange: '₹0 - ₹4,200/yr',
  networkHospitals: '5,000+',
  coverageTypes: [
    {
      icon: Heart,
      label: 'Medical',
      desc: 'Hospitalisation, surgeries, OPD visits',
      color: '#fff',
      bg: 'linear-gradient(135deg, #ef4444 0%, #f87171 100%)',
    },
    {
      icon: Smile,
      label: 'Dental',
      desc: 'Fillings, implants, orthodontics',
      color: '#fff',
      bg: 'linear-gradient(135deg, #f97316 0%, #fb923c 100%)',
    },
    {
      icon: Eye,
      label: 'Vision',
      desc: 'Eyeglasses, contacts, eye exams',
      color: '#fff',
      bg: 'linear-gradient(135deg, #3b82f6 0%, #60a5fa 100%)',
    },
    {
      icon: Zap,
      label: 'Life Insurance',
      desc: 'Coverage up to ₹50L for your family',
      color: '#fff',
      bg: 'linear-gradient(135deg, #eab308 0%, #facc15 100%)',
    },
    {
      icon: Shield,
      label: 'Critical Illness',
      desc: '40+ critical conditions covered',
      color: '#fff',
      bg: 'linear-gradient(135deg, #10b981 0%, #34d399 100%)',
    },
    {
      icon: Brain,
      label: 'Mental Health',
      desc: 'Therapy, counselling, wellness sessions',
      color: '#fff',
      bg: 'linear-gradient(135deg, #8b5cf6 0%, #a78bfa 100%)',
    },
  ],
  highlights: [
    'Zero waiting period for existing conditions',
    'Cashless claims at 5,000+ network hospitals',
    'Family floater plans available',
    '24/7 teleconsultation included',
  ],
};

export const PROFILE_HEADER_GRADIENT =
  'linear-gradient(90deg, var(--chart-5) 0%, var(--primary) 52%, var(--chart-4) 100%)';

export const INSURANCE_HERO_GRADIENT =
  'linear-gradient(127.24deg, var(--primary) 0%, var(--chart-4) 100%)';

export const GLASS_BORDER = 'rgba(255,255,255,0.24)';
export const GLASS_BG = 'rgba(255,255,255,0.14)';

export const POLICY_SUMMARY_METRICS = [
  { label: 'Sum Insured', value: POLICY.sumInsured },
  { label: 'Premium', value: POLICY.premiumRange },
  { label: 'Hospitals', value: POLICY.networkHospitals },
];
