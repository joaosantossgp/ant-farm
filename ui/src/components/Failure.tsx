import { Component, type ReactNode } from "react";

import { Icon } from "./Icon";
import { OutlineButton } from "./OutlineButton";

/** Says that a part of the screen broke, in its place: React would leave the window blank. */
export class Failure extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div role="alert" className="part grid justify-items-start gap-[0.6rem] p-panel">
        <p className="flex items-center gap-[0.5rem] font-semibold text-bad"><Icon name="alert" />Esta parte da tela quebrou</p>
        <p className="select-text wrap-anywhere text-note text-soft">{error.message}</p>
        <OutlineButton onClick={() => this.setState({ error: null })}>Tentar de novo</OutlineButton>
      </div>
    );
  }
}
