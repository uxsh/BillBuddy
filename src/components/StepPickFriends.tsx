import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Minus,
  Plus,
  Undo2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { BILL_LIMITS, BillData, BillItem, Friend, STICKER_OPTIONS, ShareMode } from '../types';
import {
  computeItemTotalCents,
  computeSplitBreakdown,
  formatMoney,
  getUnassignedItemCount,
  makeId,
} from '../utils/splitMath';
import { FriendStickerAvatar } from './ToonDoodles';

interface StepPickFriendsProps {
  bill: BillData;
  canUndo: boolean;
  savingCard: boolean;
  onUndo: () => void;
  onUpdateBill: (updater: (prev: BillData) => BillData, recordUndo?: boolean) => void;
  onBack: () => void;
  onFinish: () => void;
}

export function StepPickFriends({
  bill,
  canUndo,
  savingCard,
  onUndo,
  onUpdateBill,
  onBack,
  onFinish,
}: StepPickFriendsProps) {
  const [friendName, setFriendName] = useState('');
  const [friendHandle, setFriendHandle] = useState('');

  const { breakdowns, unassignedCents, grandTotalCents } = computeSplitBreakdown(bill);
  const unassignedCount = getUnassignedItemCount(bill.items, bill.friends);

  function handleAddFriend(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = friendName.trim().slice(0, BILL_LIMITS.MAX_NAME);
    if (!cleanName || bill.friends.length >= BILL_LIMITS.MAX_FRIENDS) return;

    const palettePick = STICKER_OPTIONS[bill.friends.length % STICKER_OPTIONS.length];
    const newFriend: Friend = {
      id: makeId('f'),
      name: cleanName,
      handle: friendHandle.trim().slice(0, BILL_LIMITS.MAX_HANDLE),
      color: palettePick.color,
      sticker: palettePick.kind,
    };

    onUpdateBill(
      (prev) => {
        const nextFriends = [...prev.friends, newFriend];
        return {
          ...prev,
          friends: nextFriends,
          payerFriendId: prev.payerFriendId || newFriend.id,
          payerHandle: prev.payerHandle || newFriend.handle,
        };
      },
      true
    );

    setFriendName('');
    setFriendHandle('');
  }

  function removeFriend(friendId: string) {
    onUpdateBill(
      (prev) => {
        const nextFriends = prev.friends.filter((f) => f.id !== friendId);
        const nextPayer =
          prev.payerFriendId === friendId ? nextFriends[0]?.id || '' : prev.payerFriendId;
        const nextItems = prev.items.map((it) => {
          const nextShares = { ...it.shares };
          delete nextShares[friendId];
          return { ...it, shares: nextShares };
        });
        return {
          ...prev,
          friends: nextFriends,
          payerFriendId: nextPayer,
          items: nextItems,
        };
      },
      true
    );
  }

  function setItemMode(itemId: string, mode: ShareMode) {
    onUpdateBill(
      (prev) => ({
        ...prev,
        items: prev.items.map((it) => {
          if (it.id !== itemId) return it;
          if (mode === 'everyone') {
            return { ...it, shareMode: 'everyone', shares: {} };
          }
          if (mode === 'one') {
            const firstId = prev.friends[0]?.id;
            return {
              ...it,
              shareMode: 'one',
              shares: firstId ? { [firstId]: 1 } : {},
            };
          }
          const seeded: Record<string, number> = {};
          prev.friends.forEach((f) => {
            seeded[f.id] = it.shares[f.id] ?? 1;
          });
          return { ...it, shareMode: 'custom', shares: seeded };
        }),
      }),
      true
    );
  }

  function toggleOneFriend(item: BillItem, friendId: string) {
    onUpdateBill(
      (prev) => ({
        ...prev,
        items: prev.items.map((it) => {
          if (it.id !== item.id) return it;
          return { ...it, shareMode: 'one', shares: { [friendId]: 1 } };
        }),
      }),
      true
    );
  }

  function adjustCustomWeight(item: BillItem, friendId: string, delta: number) {
    onUpdateBill(
      (prev) => ({
        ...prev,
        items: prev.items.map((it) => {
          if (it.id !== item.id) return it;
          const current = Number(it.shares[friendId]) || 0;
          const nextVal = Math.max(0, Math.min(20, current + delta));
          return {
            ...it,
            shareMode: 'custom',
            shares: { ...it.shares, [friendId]: nextVal },
          };
        }),
      }),
      true
    );
  }

  function selectPayer(friend: Friend) {
    onUpdateBill(
      (prev) => ({
        ...prev,
        payerFriendId: friend.id,
        payerHandle: friend.handle || prev.payerHandle,
      }),
      false
    );
  }

  const canProceed = bill.friends.length > 0 && bill.items.length > 0 && unassignedCount === 0;

  return (
    <div className="space-y-4 sm:space-y-5 toon-pop">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold text-[#6C5A4B]">Step 2 of 3</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#2B2118]">Pick friends & items</h2>
        </div>
        {canUndo && (
          <button
            type="button"
            onClick={onUndo}
            className="toon-pill-btn bg-[#FFFCF4] text-[#2B2118] px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 min-h-[42px]"
          >
            <Undo2 className="w-4 h-4" />
            Undo
          </button>
        )}
      </div>

      {/* Add Friends */}
      <div className="toon-card p-4 sm:p-5">
        <h3 className="font-display text-lg sm:text-xl font-bold text-[#2B2118] mb-2.5">Who joined this bill?</h3>

        <form onSubmit={handleAddFriend} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 mb-4">
          <input
            type="text"
            maxLength={BILL_LIMITS.MAX_NAME}
            placeholder="First name (e.g. Aarav)"
            value={friendName}
            onChange={(e) => setFriendName(e.target.value)}
            className="toon-input sm:col-span-5 px-3.5 py-2.5 text-sm sm:text-base min-h-[44px]"
            aria-label="Friend first name"
          />
          <input
            type="text"
            maxLength={BILL_LIMITS.MAX_HANDLE}
            placeholder="UPI ID or handle (optional)"
            value={friendHandle}
            onChange={(e) => setFriendHandle(e.target.value)}
            className="toon-input sm:col-span-4 px-3.5 py-2.5 text-sm sm:text-base min-h-[44px]"
            aria-label="Optional UPI ID or short handle"
          />
          <button
            type="submit"
            disabled={!friendName.trim()}
            className="toon-pill-btn sm:col-span-3 bg-[#A6E3B8] text-[#2B2118] px-4 py-2.5 text-sm sm:text-base inline-flex items-center justify-center gap-2 min-h-[44px]"
          >
            <UserPlus className="w-4 h-4 stroke-[2.6]" />
            Add Friend
          </button>
        </form>

        {bill.friends.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-[#2B2118]/25 py-5 px-4 text-center">
            <Users className="w-6 h-6 mx-auto mb-1.5 text-[#6C5A4B]" />
            <p className="font-display text-base sm:text-lg font-bold text-[#4A3B2E]">Add everyone who shared the bill</p>
            <p className="text-xs sm:text-sm font-bold text-[#6C5A4B]">Don’t forget to add yourself too!</p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2.5 mb-4">
              {bill.friends.map((f) => (
                <div
                  key={f.id}
                  className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full border-[2.5px] border-[#2B2118] bg-[#FFFFFF] shadow-[0_2px_0_#2B2118]"
                >
                  <FriendStickerAvatar sticker={f.sticker} color={f.color} size={32} />
                  <div className="leading-tight">
                    <p className="font-display text-sm font-bold text-[#2B2118]">{f.name}</p>
                    {f.handle && <p className="text-[11px] font-bold text-[#6C5A4B] max-w-[120px] truncate">{f.handle}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFriend(f.id)}
                    className="w-8 h-8 rounded-full hover:bg-[#FFE5DF] flex items-center justify-center text-[#8A2E20]"
                    aria-label={`Remove ${f.name}`}
                  >
                    <X className="w-3.5 h-3.5 stroke-[2.8]" />
                  </button>
                </div>
              ))}
            </div>

            {/* Who paid selector */}
            <div className="pt-3.5 border-t-2 border-dashed border-[#2B2118]/15 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              <div className="md:col-span-7">
                <p className="text-xs sm:text-sm font-extrabold text-[#4A3B2E] mb-1.5">Who paid the bill?</p>
                <div className="flex flex-wrap gap-2">
                  {bill.friends.map((f) => {
                    const active = bill.payerFriendId === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => selectPayer(f)}
                        className={`toon-pill-btn px-3.5 py-1.5 text-sm inline-flex items-center gap-1.5 min-h-[42px] ${
                          active ? 'bg-[#FFD966] text-[#2B2118]' : 'bg-[#FFFCF4] text-[#4A3B2E]'
                        }`}
                      >
                        {active && <Check className="w-4 h-4 stroke-[3]" />}
                        {f.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="md:col-span-5">
                <label htmlFor="payer-upi" className="block text-xs sm:text-sm font-extrabold text-[#4A3B2E] mb-1">
                  Send money to (UPI / handle)
                </label>
                <input
                  id="payer-upi"
                  type="text"
                  maxLength={BILL_LIMITS.MAX_HANDLE}
                  placeholder="name@upi or handle"
                  value={bill.payerHandle}
                  onChange={(e) => onUpdateBill((p) => ({ ...p, payerHandle: e.target.value }), false)}
                  className="toon-input w-full px-3.5 py-2 text-sm min-h-[44px]"
                />
              </div>
            </div>
          </>
        )}
      </div>

      {/* Assign each item */}
      {bill.friends.length > 0 && (
        <div className="toon-card p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="font-display text-lg sm:text-xl font-bold text-[#2B2118]">Who ate what?</h3>
            {unassignedCount > 0 ? (
              <span className="text-xs sm:text-sm font-extrabold text-[#9A4E00]">
                {unassignedCount} {unassignedCount === 1 ? 'item needs' : 'items need'} someone picked ({formatMoney(unassignedCents, bill.currency)})
              </span>
            ) : (
              <span className="text-xs sm:text-sm font-extrabold text-[#1D6B3F] inline-flex items-center gap-1">
                <Check className="w-4 h-4 stroke-[3]" />
                Every item is assigned!
              </span>
            )}
          </div>

          <div className="divide-y-2 divide-dashed divide-[#2B2118]/15">
            {bill.items.map((item) => {
              const lineTotal = computeItemTotalCents(item);
              const selectedOneId = Object.keys(item.shares).find((k) => item.shares[k] > 0) || '';
              return (
                <div key={item.id} className="py-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-display text-base sm:text-lg font-bold text-[#2B2118] leading-snug">
                      {item.name}
                      {item.quantity > 1 && (
                        <span className="text-xs sm:text-sm font-bold text-[#6C5A4B] ml-2">×{item.quantity}</span>
                      )}
                    </p>
                    <p className="font-display text-base sm:text-lg font-bold text-[#2B2118] tabular-nums shrink-0">
                      {formatMoney(lineTotal, bill.currency)}
                    </p>
                  </div>

                  {/* Mode selector */}
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'everyone' as ShareMode, label: 'Everyone' },
                      { id: 'one' as ShareMode, label: 'One person' },
                      { id: 'custom' as ShareMode, label: 'Custom shares' },
                    ].map((opt) => {
                      const active = item.shareMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setItemMode(item.id, opt.id)}
                          className={`toon-chip px-3.5 py-1.5 rounded-full border-2 border-[#2B2118] text-xs font-extrabold min-h-[40px] ${
                            active ? 'bg-[#8AD8F5] text-[#2B2118]' : 'bg-[#FFFFFF] text-[#5A4A3B] hover:bg-[#FFF3D1]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {item.shareMode === 'one' && (
                    <div className="flex flex-wrap gap-2 pt-0.5">
                      {bill.friends.map((f) => {
                        const active = selectedOneId === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => toggleOneFriend(item, f.id)}
                            className={`toon-chip px-3 py-1.5 rounded-full border-2 border-[#2B2118] text-xs sm:text-sm font-bold inline-flex items-center gap-2 min-h-[42px] ${
                              active ? 'bg-[#FFD966] text-[#2B2118]' : 'bg-[#FFFCF4] text-[#4A3B2E]'
                            }`}
                          >
                            <span
                              className="w-3 h-3 rounded-full border border-[#2B2118]"
                              style={{ backgroundColor: f.color }}
                            />
                            {f.name}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {item.shareMode === 'custom' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-0.5">
                      {bill.friends.map((f) => {
                        const weight = Number(item.shares[f.id]) || 0;
                        return (
                          <div
                            key={f.id}
                            className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-2xl border-2 border-[#2B2118] ${
                              weight > 0 ? 'bg-[#FFF5D6]' : 'bg-[#FFFFFF] opacity-75'
                            }`}
                          >
                            <span className="font-bold text-sm text-[#2B2118] truncate">{f.name}</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => adjustCustomWeight(item, f.id, -1)}
                                className="w-9 h-9 rounded-full border-2 border-[#2B2118] bg-[#FFFFFF] flex items-center justify-center"
                                aria-label={`Decrease ${f.name}'s share`}
                              >
                                <Minus className="w-3.5 h-3.5 stroke-[2.8]" />
                              </button>
                              <span className="w-6 text-center font-display font-bold text-sm tabular-nums">
                                {weight}
                              </span>
                              <button
                                type="button"
                                onClick={() => adjustCustomWeight(item, f.id, 1)}
                                className="w-9 h-9 rounded-full border-2 border-[#2B2118] bg-[#FFD966] flex items-center justify-center"
                                aria-label={`Increase ${f.name}'s share`}
                              >
                                <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Live Fair Split Preview */}
      {breakdowns.length > 0 && (
        <div className="toon-card p-4 sm:p-5 bg-[#FFF4D6]">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="font-display text-lg sm:text-xl font-bold text-[#2B2118]">Live split preview</h3>
            <span className="font-display text-base sm:text-lg font-bold text-[#2B2118] tabular-nums">
              Total {formatMoney(grandTotalCents, bill.currency)}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {breakdowns.map((b) => (
              <div
                key={b.friend.id}
                className="rounded-2xl border-2 border-[#2B2118] bg-[#FFFCF4] p-2.5 flex items-center gap-2"
              >
                <FriendStickerAvatar sticker={b.friend.sticker} color={b.friend.color} size={34} />
                <div className="min-w-0">
                  <p className="font-bold text-xs sm:text-sm text-[#2B2118] truncate">{b.friend.name}</p>
                  <p className="font-display text-sm sm:text-base font-bold text-[#2B2118] tabular-nums">
                    {formatMoney(b.totalOwedCents, bill.currency)}
                  </p>
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs font-bold text-[#5A4A3B] mt-2.5">
            Tax, tip, and discounts are split fairly in proportion—rounded cleanly so everyone’s shares add up to the exact bill.
          </p>
        </div>
      )}

      {/* Compact Sticky Step Navigation — always visible without scrolling */}
      <div className="sticky bottom-2 z-20 rounded-2xl border-[2.5px] border-[#2B2118] bg-[#FFF8E7]/95 backdrop-blur-xs shadow-[0_4px_0_#2B2118] px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className="toon-pill-btn bg-[#FFFCF4] text-[#2B2118] px-4 py-2.5 text-sm inline-flex items-center gap-1.5 min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
          Back
        </button>

        <div className="hidden sm:block text-center">
          <p className="text-[11px] font-extrabold text-[#6C5A4B]">
            {bill.friends.length === 0
              ? 'Add at least 1 friend'
              : unassignedCount > 0
              ? `${unassignedCount} unassigned`
              : `${bill.friends.length} friends · Ready!`}
          </p>
          <p className="font-display text-base font-bold text-[#2B2118] tabular-nums leading-tight">
            {formatMoney(grandTotalCents, bill.currency)}
          </p>
        </div>

        <button
          type="button"
          disabled={!canProceed || savingCard}
          onClick={onFinish}
          className="toon-pill-btn bg-[#FFD966] text-[#2B2118] px-5 sm:px-7 py-2.5 text-sm sm:text-base inline-flex items-center gap-1.5 whitespace-nowrap min-h-[46px]"
        >
          {savingCard ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Making card...
            </>
          ) : (
            <>
              Next: Share Card
              <ArrowRight className="w-4 h-4 stroke-[2.6]" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
