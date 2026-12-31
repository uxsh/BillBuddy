import { ArrowLeft, Mail, ShieldCheck, FileText, Info } from 'lucide-react';
import { DoodleStar } from './ToonDoodles';

export type PolicyPageKind = 'about' | 'privacy' | 'terms' | 'contact';

interface PolicyPagesViewProps {
  page: PolicyPageKind;
  onNavigate: (page: PolicyPageKind) => void;
  onBackHome: () => void;
  onStartNew: () => void;
}

const CONTACT_EMAIL =
  (import.meta.env.VITE_CONTACT_EMAIL as string | undefined)?.trim() || '0xshubhamsingh@gmail.com';

export function PolicyPagesView({
  page,
  onNavigate,
  onBackHome,
  onStartNew,
}: PolicyPagesViewProps) {
  const tabs: { id: PolicyPageKind; label: string }[] = [
    { id: 'about', label: 'About' },
    { id: 'privacy', label: 'Privacy Policy' },
    { id: 'terms', label: 'Terms of Use' },
    { id: 'contact', label: 'Contact' },
  ];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-14 space-y-5 toon-pop">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackHome}
          className="toon-pill-btn bg-[#FFFCF4] text-[#2B2118] px-4 py-2 text-sm inline-flex items-center gap-1.5 min-h-[42px]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Bill Buddy
        </button>

        <nav aria-label="Information pages" className="flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onNavigate(tab.id)}
              className={`toon-chip px-3.5 py-1.5 rounded-full border-2 border-[#2B2118] text-xs font-extrabold min-h-[36px] ${
                page === tab.id ? 'bg-[#FFD966] text-[#2B2118]' : 'bg-[#FFFCF4] text-[#4A3B2E]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      <article className="toon-card p-6 sm:p-8 space-y-5 text-[#2B2118]">
        {page === 'about' && (
          <>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full border-2 border-[#2B2118] bg-[#FFD966] flex items-center justify-center shrink-0">
                <Info className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold">About Bill Buddy</h1>
                <p className="text-xs font-extrabold text-[#6C5A4B]">
                  Friendly, fast group bill splitting without the spreadsheet headache
                </p>
              </div>
            </div>

            <p className="text-sm sm:text-base font-semibold leading-relaxed text-[#4A3B2E]">
              Bill Buddy helps friends, roommates, coworkers, and travel groups split restaurant bills and
              shared receipts fairly down to the exact rupee or cent. Instead of guessing or doing mental
              math over tax, service charges, tips, and discounts, you can enter or snap a receipt, assign
              each dish to the people who shared it, and generate a clear summary card.
            </p>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-bold">Key Principles</h2>
              <ul className="list-disc pl-5 space-y-1.5 text-sm font-semibold text-[#4A3B2E]">
                <li>
                  <strong>No account required to start:</strong> Anyone can create a bill split as a guest.
                  Guest share links stay active for 24 hours and expire automatically.
                </li>
                <li>
                  <strong>Proportional extras math:</strong> Taxes, tips, service charges, and discounts are
                  allocated proportionally based on each friend&apos;s item subtotal so nobody overpays.
                </li>
                <li>
                  <strong>No money held in-app:</strong> Bill Buddy calculates shares and tracks payment
                  confirmations, while actual transfers happen directly via UPI, cash, or your preferred app.
                </li>
                <li>
                  <strong>Multi-currency support:</strong> Supports Indian Rupees (INR), US Dollars (USD),
                  Euros (EUR), British Pounds (GBP), and Japanese Yen (JPY).
                </li>
              </ul>
            </section>

            <div className="pt-2">
              <button
                type="button"
                onClick={onStartNew}
                className="toon-pill-btn bg-[#FFD966] text-[#2B2118] px-6 py-3 text-sm inline-flex items-center gap-2 min-h-[46px]"
              >
                <DoodleStar className="w-4 h-4" fill="#FFFFFF" />
                Try Splitting a Bill
              </button>
            </div>
          </>
        )}

        {page === 'privacy' && (
          <>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full border-2 border-[#2B2118] bg-[#A6E3B8] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold">Privacy Policy</h1>
                <p className="text-xs font-extrabold text-[#6C5A4B]">Last updated: December 2026</p>
              </div>
            </div>

            <p className="text-sm font-semibold leading-relaxed text-[#4A3B2E]">
              Your privacy matters to us. This Privacy Policy explains what information Bill Buddy collects,
              how it is used, and how cookies and advertising partners such as Google AdSense operate on
              this site.
            </p>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold">1. Information You Provide</h2>
              <ul className="list-disc pl-5 space-y-1.5 text-sm font-semibold text-[#4A3B2E]">
                <li>
                  <strong>Bill and friend details:</strong> Item names, amounts, first names/nicknames, and
                  optional payment handles (such as a UPI ID) entered to build a bill card. Guest bill cards
                  are stored temporarily and automatically expire after 24 hours.
                </li>
                <li>
                  <strong>Optional Google Sign-In:</strong> If you choose to sign in with Google via Firebase
                  Authentication to save cards permanently, we store your account user ID, display name, and
                  saved bill cards in Google Cloud Firestore so you can access them later.
                </li>
                <li>
                  <strong>Receipt photo scanning:</strong> When you choose to scan a receipt photo, the image
                  is processed solely to extract line items and totals. Bill Buddy does not permanently store
                  uploaded receipt photos on our servers.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold">2. Browser Storage &amp; Cookies</h2>
              <p className="text-sm font-semibold leading-relaxed text-[#4A3B2E]">
                Bill Buddy uses browser local storage to save your active draft bill, recent guest cards, and
                theme preferences on your device so your work is not lost if you refresh the page.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold">
                3. Google AdSense, Third-Party Cookies &amp; Advertising
              </h2>
              <p className="text-sm font-semibold leading-relaxed text-[#4A3B2E]">
                Bill Buddy uses Google AdSense to display advertisements that help keep the core bill-splitting
                service free. Please note the following regarding third-party advertising:
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-sm font-semibold text-[#4A3B2E]">
                <li>
                  Third-party vendors, including Google, use cookies to serve ads based on a user&apos;s prior
                  visits to this website or other websites on the Internet.
                </li>
                <li>
                  Google&apos;s use of advertising cookies enables it and its partners to serve ads to users
                  based on their visit to Bill Buddy and/or other sites on the Internet.
                </li>
                <li>
                  Users may opt out of personalized advertising by visiting{' '}
                  <a
                    href="https://myaccount.google.com/preferences"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-extrabold text-[#2B2118]"
                  >
                    Google Ads Settings
                  </a>
                  . Alternatively, users can opt out of a third-party vendor&apos;s use of cookies for
                  personalized advertising by visiting{' '}
                  <a
                    href="https://www.aboutads.info/choices/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-extrabold text-[#2B2118]"
                  >
                    www.aboutads.info/choices
                  </a>
                  .
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold">4. Data Deletion &amp; Contact</h2>
              <p className="text-sm font-semibold leading-relaxed text-[#4A3B2E]">
                You can delete any saved bill card directly from your Saved Cards shelf at any time, or clear
                local drafts from your browser. For privacy questions or account data removal requests, contact{' '}
                <a href={`mailto:${CONTACT_EMAIL}`} className="underline font-extrabold text-[#2B2118]">
                  {CONTACT_EMAIL}
                </a>
                .
              </p>
            </section>
          </>
        )}

        {page === 'terms' && (
          <>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full border-2 border-[#2B2118] bg-[#8AD8F5] flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold">Terms of Use</h1>
                <p className="text-xs font-extrabold text-[#6C5A4B]">Last updated: December 2026</p>
              </div>
            </div>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold">1. Service Scope</h2>
              <p className="text-sm font-semibold leading-relaxed text-[#4A3B2E]">
                Bill Buddy is a calculation and sharing utility for dividing group expenses. Bill Buddy is not
                a bank, payment processor, or escrow service, and never holds, transmits, or guarantees funds
                between users.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold">2. Accuracy of Calculations &amp; Scans</h2>
              <p className="text-sm font-semibold leading-relaxed text-[#4A3B2E]">
                Automated receipt scanning is provided for convenience and may occasionally misread faded or
                crumpled receipts. You are responsible for reviewing item names, prices, taxes, and totals
                before sharing a bill card with friends.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold">3. Acceptable Use</h2>
              <p className="text-sm font-semibold leading-relaxed text-[#4A3B2E]">
                You agree not to misuse the service, upload unlawful or harmful content, attempt to bypass
                rate or payload limits, or scrape other users&apos; bill data. Guest cards expire automatically
                after 24 hours and may be removed sooner if abused.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold">4. Disclaimer</h2>
              <p className="text-sm font-semibold leading-relaxed text-[#4A3B2E]">
                Bill Buddy is provided &ldquo;as is&rdquo; without warranties of any kind. We strive for high
                uptime and accurate math, but cannot guarantee uninterrupted availability.
              </p>
            </section>
          </>
        )}

        {page === 'contact' && (
          <>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full border-2 border-[#2B2118] bg-[#FF9E8A] flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold">Contact Us</h1>
                <p className="text-xs font-extrabold text-[#6C5A4B]">
                  Feedback, bug reports, privacy requests, or support
                </p>
              </div>
            </div>

            <p className="text-sm sm:text-base font-semibold leading-relaxed text-[#4A3B2E]">
              Have a question about Bill Buddy, spotted a receipt-reading quirk, or want to request account
              data deletion? Reach out directly by email and we&apos;ll get back to you as soon as possible.
            </p>

            <div className="rounded-2xl border-2 border-[#2B2118] bg-[#FFF4D6] p-5 space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wide text-[#6C5A4B]">
                Direct Support Email
              </p>
              <a
                href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Bill Buddy Support')}`}
                className="font-display text-lg sm:text-xl font-bold text-[#2B2118] underline break-all"
              >
                {CONTACT_EMAIL}
              </a>
              <p className="text-xs font-bold text-[#5A4A3B]">
                Please include your bill title or screenshot (without sensitive bank details) if reporting
                an issue.
              </p>
            </div>
          </>
        )}
      </article>
    </div>
  );
}
