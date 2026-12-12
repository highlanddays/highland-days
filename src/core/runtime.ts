import { CommandDispatcher, HANDLERS, type Command, type DispatchResult, type StateListener } from './commands';
import { EventBus } from './events';
import { createInitialState, type GameState, type InitialStateOptions } from './state';

export class GameRuntime {
  readonly bus: EventBus;
  private dispatcher: CommandDispatcher;
  private readonly offs = new Map<StateListener, () => void>();
  constructor(initial: GameState, bus: EventBus = new EventBus()) {
    this.bus = bus;
    this.dispatcher = new CommandDispatcher(initial, bus, HANDLERS);
  }
  static create(options: InitialStateOptions, bus?: EventBus): GameRuntime {
    return new GameRuntime(createInitialState(options), bus);
  }
  getState(): GameState {
    return this.dispatcher.getState();
  }
  dispatch(command: Command): DispatchResult {
    return this.dispatcher.dispatch(command);
  }
  reset(state: GameState): void {
    this.dispatcher = new CommandDispatcher(state, this.bus, HANDLERS);
    for (const listener of this.offs.keys()) this.offs.set(listener, this.dispatcher.subscribe(listener));
  }
  subscribe(listener: StateListener): () => void {
    this.offs.get(listener)?.();
    this.offs.set(listener, this.dispatcher.subscribe(listener));
    return () => {
      this.offs.get(listener)?.();
      this.offs.delete(listener);
    };
  }
}
