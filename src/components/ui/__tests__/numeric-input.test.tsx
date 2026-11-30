import React, { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { NumericInput } from '../numeric-input';

function Harness(props: Partial<React.ComponentProps<typeof NumericInput>> & { initial: number }) {
  const { initial, ...rest } = props;
  const [value, setValue] = useState(initial);
  return (
    <>
      <NumericInput aria-label="field" value={value} onValueChange={setValue} {...rest} />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe('NumericInput', () => {
  it('can be cleared and retyped (age 1 -> 33)', () => {
    render(<Harness initial={1} min={1} max={120} />);
    const input = screen.getByLabelText('field');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '' } });
    expect(input).toHaveValue('');
    fireEvent.change(input, { target: { value: '3' } });
    fireEvent.change(input, { target: { value: '33' } });
    expect(input).toHaveValue('33');
    expect(screen.getByTestId('value')).toHaveTextContent('33');
  });

  it('restores the last good value when left empty', () => {
    render(<Harness initial={75} decimal min={1} />);
    const input = screen.getByLabelText('field');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(input).toHaveValue('75');
  });

  it('accepts a comma decimal and negative numbers when allowed', () => {
    render(<Harness initial={70} decimal />);
    const input = screen.getByLabelText('field');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '72,5' } });
    expect(screen.getByTestId('value')).toHaveTextContent('72.5');
  });

  it('lets you type a minus sign first', () => {
    render(<Harness initial={0} allowNegative min={-1500} max={1500} />);
    const input = screen.getByLabelText('field');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.change(input, { target: { value: '-' } });
    expect(input).toHaveValue('-');
    fireEvent.change(input, { target: { value: '-300' } });
    expect(screen.getByTestId('value')).toHaveTextContent('-300');
  });

  it('ignores letters', () => {
    render(<Harness initial={5} />);
    const input = screen.getByLabelText('field');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '5a' } });
    expect(input).toHaveValue('5');
  });
});
