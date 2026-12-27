import { Component, type ReactNode } from "react";

import { StateBanner } from "./StateBanner";

/** Says that a part of the screen broke, in its place: React would leave the window blank. */
export class Failure extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return <StateBanner size="dense" variant="error" title="This part of the screen failed" details={error.message} onRetry={() => this.setState({ error: null })} />;
  }
}
