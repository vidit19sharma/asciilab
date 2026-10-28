import { WarningCircle } from "@phosphor-icons/react";
import { Component, type ReactNode } from "react";
import { Button } from "../components/ui/Button.tsx";
import { strings } from "../strings.ts";

interface Props {
  children?: ReactNode;
  /** Runs before the reset, e.g. a reload when the browser has cached the failed import. */
  onRetry?: () => void;
}

interface State {
  failed: boolean;
}

/** Catches a failed lazy chunk; Retry runs `onRetry` (if any) and re-renders the children. */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="mx-auto flex max-w-[1440px] flex-col items-start gap-3 px-4 pb-16 md:px-6">
        <div role="alert" className="flex items-start gap-1.5 text-caption text-danger">
          <WarningCircle size={16} weight="bold" aria-hidden="true" className="mt-px shrink-0" />
          <span>{strings.errors.chunkFailed}</span>
        </div>
        <Button
          variant="secondary"
          onClick={() => {
            this.props.onRetry?.();
            this.setState({ failed: false });
          }}
        >
          {strings.actions.retry}
        </Button>
      </div>
    );
  }
}
