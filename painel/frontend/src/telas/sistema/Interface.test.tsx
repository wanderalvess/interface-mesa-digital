import { cleanup, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { escolherDensidade, escolherModo, iniciarInterface } from "../../estado/interface";
import { ModalInterface } from "./Interface";

afterEach(() => {
  cleanup();
  escolherDensidade("auto");
  escolherModo("normal");
  localStorage.clear();
});

describe("Aparência do mixer", () => {
  it("escolher modo e densidade pinta a página e guarda no aparelho", async () => {
    const u = userEvent.setup();
    render(<ModalInterface aoFechar={() => undefined} />);
    await u.click(screen.getByRole("radio", { name: /Palco/ }));
    await u.click(screen.getByRole("radio", { name: /Toque/ }));
    expect(document.documentElement.getAttribute("data-modo")).toBe("palco");
    expect(document.documentElement.getAttribute("data-densidade")).toBe("toque");
    expect(localStorage.getItem("interface_modo")).toBe("palco");
    expect(localStorage.getItem("interface_densidade")).toBe("toque");
  });

  it("iniciarInterface pinta o que já está escolhido", () => {
    escolherModo("analogico");
    document.documentElement.removeAttribute("data-modo");
    iniciarInterface();
    expect(document.documentElement.getAttribute("data-modo")).toBe("analogico");
  });
});
