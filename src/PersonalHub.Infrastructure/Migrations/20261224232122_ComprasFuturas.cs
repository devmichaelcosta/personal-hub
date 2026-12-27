using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PersonalHub.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ComprasFuturas : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ComprasFuturas",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UsuarioId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    NomeProduto = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    PrecoAlvo = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    Prioridade = table.Column<int>(type: "int", nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    CriadaEmUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    AtualizadaEmUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ComprasFuturas", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ComprasFuturas_Usuarios_UsuarioId",
                        column: x => x.UsuarioId,
                        principalTable: "Usuarios",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ComprasFuturasLinks",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CompraFuturaId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Url = table.Column<string>(type: "nvarchar(2048)", maxLength: 2048, nullable: false),
                    Loja = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    PrecoAtual = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    Disponivel = table.Column<bool>(type: "bit", nullable: true),
                    VerificadoEmUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ProximaVerificacaoEmUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ErroUltimaVerificacao = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ComprasFuturasLinks", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ComprasFuturasLinks_ComprasFuturas_CompraFuturaId",
                        column: x => x.CompraFuturaId,
                        principalTable: "ComprasFuturas",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ComprasFuturasHistoricoPrecos",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CompraFuturaLinkId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Preco = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    Disponivel = table.Column<bool>(type: "bit", nullable: true),
                    ObservadoEmUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ComprasFuturasHistoricoPrecos", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ComprasFuturasHistoricoPrecos_ComprasFuturasLinks_CompraFuturaLinkId",
                        column: x => x.CompraFuturaLinkId,
                        principalTable: "ComprasFuturasLinks",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ComprasFuturas_UsuarioId_Status_CriadaEmUtc",
                table: "ComprasFuturas",
                columns: new[] { "UsuarioId", "Status", "CriadaEmUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_ComprasFuturasHistoricoPrecos_CompraFuturaLinkId_ObservadoEmUtc",
                table: "ComprasFuturasHistoricoPrecos",
                columns: new[] { "CompraFuturaLinkId", "ObservadoEmUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_ComprasFuturasLinks_CompraFuturaId",
                table: "ComprasFuturasLinks",
                column: "CompraFuturaId");

            migrationBuilder.CreateIndex(
                name: "IX_ComprasFuturasLinks_ProximaVerificacaoEmUtc",
                table: "ComprasFuturasLinks",
                column: "ProximaVerificacaoEmUtc");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ComprasFuturasHistoricoPrecos");

            migrationBuilder.DropTable(
                name: "ComprasFuturasLinks");

            migrationBuilder.DropTable(
                name: "ComprasFuturas");
        }
    }
}
