// Setup > Settings > Invoice Profiles editor: several GST numbers, QR upload controls.
import { describe, it, expect } from "vitest";
import { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { InvoiceProfilesEditor } from "@/components/setup/InvoiceProfilesEditor";
import { parseInvoiceProfiles, type InvoiceProfile } from "@/lib/invoiceProfiles";

let latest: InvoiceProfile[] = [];
function Harness({ initial }: { initial: unknown }) {
  const [v, setV] = useState<InvoiceProfile[]>(parseInvoiceProfiles(initial));
  latest = v;
  return <InvoiceProfilesEditor value={v} onChange={(n) => { latest = n; setV(n); }} />;
}

describe("InvoiceProfilesEditor", () => {
  it("adds a second GST number (empty row stays while typing) and saves both", () => {
    render(<Harness initial={[{ id: "a", label: "Fuerte Developers", gstin: "24AAFCF8326A1Z1", upiId: "x@y", isDefault: true }]} />);
    expect((screen.getByLabelText("GST Number 1") as HTMLInputElement).value).toBe("24AAFCF8326A1Z1");
    fireEvent.click(screen.getByRole("button", { name: /Add GST number/ }));
    const second = screen.getByLabelText("GST Number 2") as HTMLInputElement;
    expect(second.value).toBe("");
    fireEvent.change(second, { target: { value: "27aafcf8326a1z5" } });
    expect(latest[0].gstins).toEqual(["24AAFCF8326A1Z1", "27AAFCF8326A1Z5"]);
    expect(latest[0].gstin).toBe("24AAFCF8326A1Z1");
    fireEvent.click(screen.getAllByRole("button", { name: "Remove GST number" })[0]);
    expect(latest[0].gstins).toEqual(["27AAFCF8326A1Z5"]);
    expect(latest[0].gstin).toBe("27AAFCF8326A1Z5");
  });

  it("shows Upload QR, and Change/Remove once a QR image is saved", () => {
    render(<Harness initial={[{ id: "a", label: "P", upiId: "x@y", qrImage: "data:image/png;base64,iVBORw0KGgo=", isDefault: true }]} />);
    expect(screen.getByText("Change QR")).toBeTruthy();
    expect(screen.getByTestId("profile-qr").innerHTML).toContain("<img");
    fireEvent.click(screen.getByRole("button", { name: /Remove uploaded QR/ }));
    expect(latest[0].qrImage).toBe("");
    expect(screen.getByText("Upload QR")).toBeTruthy();
    expect(screen.getByTestId("profile-qr").innerHTML).toContain("<svg");
  });
});
