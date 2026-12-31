import React from 'react';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('Bill Buddy caught an unexpected hiccup:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#FFF8E7]">
          <div className="toon-card max-w-md w-full p-8 text-center">
            <h1 className="text-3xl font-bold text-[#2B2118] mb-3">Oops, little hiccup!</h1>
            <p className="text-[#5A4A3B] font-semibold mb-6">
              Something bumped into the page. Tap below to start fresh—your saved bills are still safe.
            </p>
            <button
              onClick={() => window.location.assign(window.location.pathname)}
              className="toon-pill-btn bg-[#FFD966] text-[#2B2118] px-7 py-3 text-base"
            >
              Refresh Bill Buddy
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
