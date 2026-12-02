export type Role = 'user' | 'admin'
export type AccountStatus = 'active' | 'blocked'

export interface Profile {
  id: string
  email: string | null
  phone: string | null
  role: Role
  status: AccountStatus
  credits: number
  created_at: string
}

export interface PublicSettings {
  build_cost: number
  fix_cost: number
  chat_cost: number
  starting_credits: number
  payments_enabled: boolean
  payment_provider: 'none' | 'paystack' | 'flutterwave'
  contact_whatsapp: string
  contact_phone: string
  contact_message: string
  currency: string
  credit_packages: CreditPackage[]
}

export interface CreditPackage {
  credits: number
  price: number
}

export type RobotStatus = 'draft' | 'building' | 'ready' | 'failed'

export interface Robot {
  id: string
  user_id: string
  title: string
  status: RobotStatus
  file_name: string | null
  mq5_code?: string | null
  created_at: string
  updated_at: string
}

export interface ChatMessage {
  id: string
  robot_id: string
  role: 'user' | 'assistant'
  kind: 'chat' | 'build' | 'fix'
  content: string
  created_at: string
}

export interface CreditTransaction {
  id: string
  user_id: string
  amount: number
  reason: string
  actor: 'system' | 'admin'
  balance_after: number
  robot_id: string | null
  created_at: string
}

export interface AppSettings extends PublicSettings {
  rate_limit_per_hour: number
  ai_model: string
  system_prompt: string
  updated_at: string
}

export interface Payment {
  id: string
  user_id: string
  provider: 'paystack' | 'flutterwave' | 'manual'
  reference: string
  amount: number
  currency: string
  credits: number
  status: 'pending' | 'success' | 'failed'
  created_at: string
  completed_at: string | null
}

export interface AdminStats {
  total_users: number
  blocked_users: number
  total_robots: number
  credits_used_today: number
  credits_used_month: number
}
