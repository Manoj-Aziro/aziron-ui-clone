import { Button } from '@/components/ui/button';
import { useAppDispatch } from '@/hooks/useRedux';
import { fetchCounterValue } from '@/redux/actions/counterActions';
import { decrement, increment, reset } from '@/redux/slices/counterSlice';

function CounterControls() {
  const dispatch = useAppDispatch();

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => dispatch(decrement())}>
        Decrement
      </Button>
      <Button variant="secondary" onClick={() => dispatch(reset())}>
        Reset
      </Button>
      <Button onClick={() => dispatch(increment())}>Increment</Button>
      <Button variant="ghost" onClick={() => dispatch(fetchCounterValue())}>
        Fetch Random Value
      </Button>
    </div>
  );
}

export default CounterControls;
