// Visual feedback only. The billing provider and the existing status poll own the state.
export function PaymentLight({ confirmed = false }: { confirmed?: boolean }) {
  return <span aria-hidden="true" className="payment-light" data-confirmed={confirmed}>
    <i /><i /><i />
  </span>;
}
