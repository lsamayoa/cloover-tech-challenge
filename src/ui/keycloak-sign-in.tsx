/**
 * The primary sign-in path when Keycloak is configured. A plain link, not `next/link`: the target is a route
 * handler that redirects to Keycloak, so there is nothing to prefetch and it works before JavaScript loads.
 */
export function KeycloakSignIn({ register = false }: { register?: boolean }) {
  return (
    <div className="provider-sign-in">
      <a className="button block" href={`/api/auth/keycloak/start${register ? "?register=1" : ""}`}>
        {register ? "Register with Keycloak" : "Continue with Keycloak"}
      </a>
      <p className="divider"><span>Or use email and password</span></p>
    </div>
  );
}
