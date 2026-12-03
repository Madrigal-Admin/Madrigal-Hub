export const ROLE_LABELS = {
  admin_general: 'Admin general',
  admin_financiar: 'Admin Financiar',
  angajat: 'Angajat',
}

export const esteAdmin = (rol) => rol === 'admin_general' || rol === 'admin_financiar'

export const STARI_REFERAT = {
  ciorna: { label: 'Ciornă', clasa: 'bg-[#F0F0F2] text-[#6B6E75]' },
  trimis: { label: 'Trimis la aprobare', clasa: 'bg-[#E6F0F8] text-[#2D5F8A]' },
  aprobat: { label: 'Aprobat', clasa: 'bg-[#E4F5EC] text-[#217A4B]' },
  respins: { label: 'Respins', clasa: 'bg-[#FDE9E7] text-[#C4352B]' },
  anulat: { label: 'Anulat', clasa: 'bg-slate-100 text-slate-400 line-through' },
}

export const STARI_DECONT = {
  ciorna: { label: 'Ciornă', clasa: 'bg-[#F0F0F2] text-[#6B6E75]' },
  depus: { label: 'Depus', clasa: 'bg-[#E6F0F8] text-[#2D5F8A]' },
  verificat: { label: 'Verificat', clasa: 'bg-[#E4F5EC] text-[#217A4B]' },
  anulat: { label: 'Anulat', clasa: 'bg-slate-100 text-slate-400 line-through' },
}
