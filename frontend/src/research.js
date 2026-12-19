export const plans = {
  free:'Continue with free practice',
  week49:'7 days · ₹49 · Interview sprint',
  month149:'30 days · ₹149 · Placement preparation',
  season299:'90 days · ₹299 · Placement season',
  unsure:'I need more information'
}
export const employers = {
  general:'General role-based practice',tcs:'TCS',infosys:'Infosys',accenture:'Accenture',
  wipro:'Wipro',other:'Another employer',unsure:'Undecided'
}
export const sources = {
  skip:'Prefer not to say',guide:'A PrepMate guide',college:'College',friend:'Friend',search:'Search engine',other:'Other'
}

export function perActive(total, active) {
  return Number.isFinite(total) && total >= 0 && Number.isInteger(active) && active > 0 ? total / active : null
}
