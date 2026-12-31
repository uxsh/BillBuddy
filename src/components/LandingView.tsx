import { ArrowRight, Bookmark, Camera, RotateCcw } from 'lucide-react';
import { DoodleSparkle, DoodleStar } from './ToonDoodles';

interface LandingViewProps {
  hasSavedDraft: boolean;
  isSignedIn: boolean;
  onStartNew: () => void;
  onResumeDraft: () => void;
  onSignIn: () => void;
  onOpenSaved: () => void;
}

const HERO_IMG = '/src/assets/images/hero_bill_buddy_1798664276837.jpg';
const CAMERA_IMG = '/src/assets/images/sticker_camera_snap_1798664276930.jpg';
const TABLE_IMG = '/src/assets/images/sticker_friends_table_1798664279077.jpg';
const PIGGY_IMG = '/src/assets/images/sticker_piggy_settled_1798664277505.jpg';

export function LandingView({
  hasSavedDraft,
  isSignedIn,
  onStartNew,
  onResumeDraft,
  onSignIn,
  onOpenSaved,
}: LandingViewProps) {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-3 sm:pt-6 pb-12 sm:pb-16">
      {/* First-screen hero: big friendly title, 1-line explanation, 2 clear buttons */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center py-3 lg:py-8">
        <div className="lg:col-span-7 text-center lg:text-left relative">
          <div className="inline-flex items-center gap-2 mb-2">
            <DoodleStar className="w-5 h-5 sm:w-6 sm:h-6 toon-wiggle" fill="#FFD966" />
            <span className="text-xs sm:text-sm font-extrabold text-[#6C5A4B] tracking-wide">
              No sign-up needed to split a bill
            </span>
          </div>

          <h1
            className="font-display font-bold text-[#2B2118] leading-[1.04] tracking-tight mb-3"
            style={{ fontSize: 'clamp(2.5rem, 6vw, 4.75rem)', textWrap: 'balance' }}
          >
            Bill Buddy
          </h1>

          <p className="text-lg sm:text-2xl font-bold text-[#4A3B2E] leading-snug mb-6 max-w-xl mx-auto lg:mx-0">
            Snap a bill, pick who ate what, share a cute card.
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center lg:justify-start gap-3 sm:gap-4">
            <button
              type="button"
              onClick={onStartNew}
              className="toon-pill-btn group bg-[#FFD966] text-[#2B2118] px-7 py-3.5 text-base sm:text-lg inline-flex items-center justify-center gap-2.5 whitespace-nowrap min-h-[52px]"
            >
              <Camera className="w-5 h-5 stroke-[2.6] transition-transform duration-200 group-hover:-rotate-6" />
              Start a New Bill
              <ArrowRight className="w-5 h-5 stroke-[2.6] transition-transform duration-200 group-hover:translate-x-1" />
            </button>

            {isSignedIn ? (
              <button
                type="button"
                onClick={onOpenSaved}
                className="toon-pill-btn bg-[#FFFCF4] text-[#2B2118] px-6 py-3.5 text-base sm:text-lg inline-flex items-center justify-center gap-2.5 whitespace-nowrap min-h-[52px]"
              >
                <Bookmark className="w-5 h-5 stroke-[2.5]" />
                Saved Cards
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="toon-pill-btn bg-[#FFFCF4] text-[#2B2118] px-6 py-3.5 text-base sm:text-lg inline-flex items-center justify-center gap-2.5 whitespace-nowrap min-h-[52px]"
              >
                <Bookmark className="w-5 h-5 stroke-[2.5]" />
                Sign In to Keep Cards
              </button>
            )}
          </div>

          {hasSavedDraft && (
            <div className="mt-4 flex justify-center lg:justify-start">
              <button
                type="button"
                onClick={onResumeDraft}
                className="toon-nav-link inline-flex items-center gap-2 text-sm font-extrabold text-[#5A4A3B] hover:text-[#2B2118] underline decoration-2 underline-offset-4 py-1.5 px-1"
              >
                <RotateCcw className="w-4 h-4" />
                Pick up where you left off
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 flex justify-center relative">
          <DoodleSparkle className="w-6 h-6 sm:w-7 sm:h-7 absolute -top-2 right-10 lg:right-2 pointer-events-none" fill="#8AD8F5" />
          <DoodleStar className="w-5 h-5 sm:w-6 sm:h-6 absolute bottom-2 left-10 lg:-left-2 pointer-events-none" fill="#FF9E8A" />
          <button
            type="button"
            onClick={onStartNew}
            aria-label="Start a New Bill"
            className="toon-card-interactive w-full max-w-[230px] sm:max-w-[320px] lg:max-w-[380px] aspect-square rounded-[30px] sm:rounded-[34px] border-[3.5px] border-[#2B2118] bg-[#FFF8E7] shadow-[0_8px_0_#2B2118] overflow-hidden toon-bob block p-0"
          >
            <img
              src={HERO_IMG}
              alt="Cheerful cartoon receipt buddy holding a pencil beside a steaming bowl of ramen"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </button>
        </div>
      </section>

      {/* Calm 3-step illustrated strip with tactile hover & tap pop */}
      <section className="mt-8 pt-6 border-t-[2.5px] border-dashed border-[#2B2118]/20">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
          <button
            type="button"
            onClick={onStartNew}
            className="toon-card-interactive group p-5 flex flex-col items-center text-center w-full"
          >
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden mb-3 bg-[#FFF8E7] transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-2">
              <img
                src={CAMERA_IMG}
                alt="Retro cartoon camera snapping a bill"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <p className="text-xs font-extrabold text-[#6C5A4B] mb-1">Step 1</p>
            <h2 className="font-display text-xl font-bold text-[#2B2118] mb-1">Add your bill</h2>
            <p className="text-sm font-bold text-[#5A4A3B]">
              Take a camera shot, upload a photo, or type the lines yourself—easy to tweak.
            </p>
          </button>

          <button
            type="button"
            onClick={onStartNew}
            className="toon-card-interactive group p-5 flex flex-col items-center text-center w-full"
          >
            <div className="w-32 h-24 sm:w-36 sm:h-28 rounded-2xl overflow-hidden mb-3 bg-[#FFF8E7] transition-transform duration-200 group-hover:scale-105 group-hover:rotate-1">
              <img
                src={TABLE_IMG}
                alt="Hand-drawn table spread with onigiri, pizza, tea, and noodles"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <p className="text-xs font-extrabold text-[#6C5A4B] mb-1">Step 2</p>
            <h2 className="font-display text-xl font-bold text-[#2B2118] mb-1">Pick who ate what</h2>
            <p className="text-sm font-bold text-[#5A4A3B]">
              Tap friends for each dish—every rupee and cent stays fair.
            </p>
          </button>

          <button
            type="button"
            onClick={onStartNew}
            className="toon-card-interactive group p-5 flex flex-col items-center text-center w-full"
          >
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden mb-3 bg-[#FFF8E7] transition-transform duration-200 group-hover:scale-105 group-hover:rotate-3">
              <img
                src={PIGGY_IMG}
                alt="Happy cartoon piggy bank with a floating coin"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <p className="text-xs font-extrabold text-[#6C5A4B] mb-1">Step 3</p>
            <h2 className="font-display text-xl font-bold text-[#2B2118] mb-1">Share & settle up</h2>
            <p className="text-sm font-bold text-[#5A4A3B]">
              Send a cute card link for WhatsApp or Instagram and track who paid.
            </p>
          </button>
        </div>
      </section>

      {/* Helpful Editorial Guide & FAQ for transparent, valuable user guidance */}
      <section
        aria-label="How Bill Buddy works and common questions"
        className="mt-10 pt-8 border-t-[2.5px] border-dashed border-[#2B2118]/20 space-y-6"
      >
        <div className="text-center max-w-2xl mx-auto space-y-1.5">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#2B2118]">
            How fair bill splitting works
          </h2>
          <p className="text-sm sm:text-base font-bold text-[#5A4A3B]">
            Built for group dinners, roommate groceries, café runs, and weekend trips—without awkward math.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          <article className="toon-card-soft p-5 space-y-1.5">
            <h3 className="font-display text-lg font-bold text-[#2B2118]">
              1. Proportional tax, tip &amp; discounts
            </h3>
            <p className="text-sm font-semibold text-[#4A3B2E] leading-relaxed">
              Instead of dividing taxes or service charges blindly, Bill Buddy distributes tax, service
              fees, tips, and discounts in proportion to each person&apos;s dish subtotal—and rounds minor
              cents cleanly so the group total always matches the receipt.
            </p>
          </article>

          <article className="toon-card-soft p-5 space-y-1.5">
            <h3 className="font-display text-lg font-bold text-[#2B2118]">
              2. Shareable cards for every chat app
            </h3>
            <p className="text-sm font-semibold text-[#4A3B2E] leading-relaxed">
              Download your itemized split as a Square or Story summary card for WhatsApp, iMessage, or
              Instagram, or send the live link so friends can mark their share paid and attach a reference
              note.
            </p>
          </article>

          <article className="toon-card-soft p-5 space-y-1.5">
            <h3 className="font-display text-lg font-bold text-[#2B2118]">
              3. Private 24-hour guest links
            </h3>
            <p className="text-sm font-semibold text-[#4A3B2E] leading-relaxed">
              You never have to create an account just to split one dinner. Guest bill cards stay active
              for 24 hours and disappear automatically—or sign in with Google anytime to keep cards on your
              personal shelf.
            </p>
          </article>

          <article className="toon-card-soft p-5 space-y-1.5">
            <h3 className="font-display text-lg font-bold text-[#2B2118]">
              4. Direct peer-to-peer settlement
            </h3>
            <p className="text-sm font-semibold text-[#4A3B2E] leading-relaxed">
              Bill Buddy never holds or transfers money. Friends pay the person who covered the check
              directly via UPI, cash, or their usual payment app, then tap &ldquo;I Paid&rdquo; on the
              card to stay organized.
            </p>
          </article>
        </div>
      </section>
    </div>
  );
}
