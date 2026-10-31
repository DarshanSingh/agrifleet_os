import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AppStateProvider } from "@/lib/app-state";
import { SignInForm } from "@/screens/auth-forms";

const mockSignIn = jest.fn();
jest.mock("@/lib/supabase", () => ({
  getSupabase: () => ({
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      signInWithPassword: (...a: unknown[]) => mockSignIn(...a),
    },
  }),
}));

async function renderForm() {
  return await render(
    <QueryClientProvider client={new QueryClient()}>
      <AppStateProvider>
        <SignInForm />
      </AppStateProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => mockSignIn.mockReset());

test("shows Hindi validation errors and makes no request for empty input", async () => {
  await renderForm();
  await fireEvent.press(await screen.findByRole("button", { name: "लॉग इन करें" }));
  expect(await screen.findByText("अपना ईमेल लिखें")).toBeTruthy();
  expect(screen.getByText("अपना पासवर्ड लिखें")).toBeTruthy();
  expect(mockSignIn).not.toHaveBeenCalled();
});

test("sends a normalised email and shows a translated auth error", async () => {
  mockSignIn.mockResolvedValue({ error: { code: "invalid_credentials", status: 400 } });
  await renderForm();
  await fireEvent.changeText(await screen.findByLabelText("ईमेल"), "  Owner@Example.COM ");
  await fireEvent.changeText(screen.getByLabelText("पासवर्ड"), "kheti2026");
  await fireEvent.press(screen.getByRole("button", { name: "लॉग इन करें" }));
  await waitFor(() =>
    expect(mockSignIn).toHaveBeenCalledWith({ email: "owner@example.com", password: "kheti2026" }),
  );
  expect(await screen.findByText("ईमेल और पासवर्ड मेल नहीं खाते। फिर से कोशिश करें।")).toBeTruthy();
});
