import 'package:material_ui/material_ui.dart';
import 'package:printing/printing.dart';
import '../../domain/entities/invoice.dart';
import '../../domain/entities/invoice_item.dart';
import '../../domain/entities/company_profile.dart';
import '../../domain/usecases/generate_invoice_pdf.dart';
import 'package:budget_app/shared/widgets/adaptive_workspace_shell.dart';
import 'package:budget_app/shared/widgets/branding_footer.dart';

class PdfPreviewPage extends StatelessWidget {
  final Invoice invoice;
  final List<InvoiceItem> items;
  final CompanyProfile profile;

  const PdfPreviewPage({
    super.key,
    required this.invoice,
    required this.items,
    required this.profile,
  });

  @override
  Widget build(BuildContext context) {
    final generatePdf = GenerateInvoicePdf();

    return AdaptiveWorkspaceShell(
      selectedIndex: 3,
      appBar: AppBar(title: Text('Invoice Preview - ${invoice.invoiceNumber}')),
      body: Column(
        children: [
          Expanded(
            child: PdfPreview(
              build: (format) => generatePdf
                  .execute(invoice: invoice, items: items, profile: profile)
                  .then((doc) => doc.save()),
              canDebug: false,
            ),
          ),
          const BrandingFooter(),
        ],
      ),
    );
  }
}
