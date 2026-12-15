// Antet comun al paginilor publice (răspuns la invitație, dezabonare, nominalizare):
// doar sigla Madrigal albă, centrată, pe fundal antracit (ca meniul Hub-ului).
export function PublicHeader() {
  return (
    <header className="flex h-[72px] items-center justify-center bg-[#26282D] px-4">
      <img src="/assets/logo-madrigal.png" alt="Corul Național de Cameră Madrigal" className="h-auto w-[170px] [filter:brightness(0)_invert(1)] sm:w-[190px]" />
    </header>
  )
}

export function PublicFooter() {
  return (
    <footer className="border-t border-[#E5E6E8] bg-white px-4 py-4 text-center text-xs text-[#6B6E75]">
      <p>
        Probleme sau întrebări?{' '}
        <a href="mailto:digitalizare@madrigal.ro" className="text-[#26282D] underline">digitalizare@madrigal.ro</a>
      </p>
    </footer>
  )
}

export function PublicLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F8F8F9]">
      <PublicHeader />
      <main className="flex flex-1 items-start justify-center px-3 py-6 sm:items-center sm:px-4 sm:py-10">
        <div className="w-full max-w-lg">{children}</div>
      </main>
      <PublicFooter />
    </div>
  )
}
