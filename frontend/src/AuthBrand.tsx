import logo from './assets/auth/finclear-logo.png';

export default function AuthBrand({ onHome }: { onHome?: () => void }) {
  const content = <>
    <span className="login-logo"><img src={logo} alt="" /></span><span>FinClear</span>
  </>;
  return onHome
    ? <button type="button" className="login-brand login-brand-home" aria-label="FinClear home" onClick={onHome}>{content}</button>
    : <div className="login-brand" aria-label="FinClear">{content}</div>;
}
