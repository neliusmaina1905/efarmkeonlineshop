//pages/admin/index.js
import Head from 'next/head'
import Link from 'next/link'

export default function AdminDashboard() {
  const cardData = [
    {
      title: 'Analytics',
      text: 'Sales over time, top products, customer trends.',
      href: '/admin/analytics',
      btnText: 'View Analytics',
      btnClass: 'btn-primary',
    },
    {
      title: 'Overview',
      text: 'Quick summary: total sales, orders, revenue.',
      href: '/admin/overview',
      btnText: 'View Overview',
      btnClass: 'btn-info text-white',
    },
    {
      title: 'Manage Products',
      text: 'View, edit or remove existing goat listings.',
      href: '/admin/products',
      btnText: 'Products',
      btnClass: 'btn-success',
    },
    {
      title: 'Add New Product',
      text: 'Upload images, video and details for a new goat.',
      href: '/admin/products',
      btnText: '+ New Product',
      btnClass: 'btn-outline-success',
    },
    {
      title: 'Manage Auctions',
      text: 'Create, edit, or remove auction events.',
      href: '/admin/auctions',
      btnText: 'Auctions',
      btnClass: 'btn-secondary',
    },
    {
      title: 'Orders',
      text: 'Review and manage customer orders & payments.',
      href: '/admin/orders',
      btnText: 'Orders',
      btnClass: 'btn-warning text-dark',
    },
    {
      title: 'Inventory & Stock Alerts',
      text: 'Track stock levels and get low-stock notifications.',
      href: '/admin/inventory',
      btnText: 'View Inventory',
      btnClass: 'btn-danger',
    },
    {
      title: 'Customer Insights',
      text: 'New vs. returning, average order value, funnels.',
      href: '/admin/customers',
      btnText: 'View Customers',
      btnClass: 'btn-secondary',
    },
    {
      title: 'Promotions & Content',
      text: 'Create discount codes, featured products, announcements.',
      href: '/admin/promotions',
      btnText: 'Manage Promotions',
      btnClass: 'btn-primary',
    },
    {
      title: 'User Management',
      text: 'Add or modify admin accounts and permissions.',
      href: '/admin/users',
      btnText: 'Manage Users',
      btnClass: 'btn-dark',
    },
    {
      title: 'Create Order',
      text: 'Build a cart for a customer and send them a payment link or STK prompt.',
      href: '/admin/create-order',
      btnText: 'Create Order',
      btnClass: 'btn-outline-primary',
    },
  ]

  return (
    <>
      <Head>
        <title>Admin Panel • EfarmerKE</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link
          href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css"
          rel="stylesheet"
        />
      </Head>

      {/* NAVBAR */}
      <nav className="navbar navbar-expand-lg" style={{ backgroundColor: '#001f3f' }}>
        <div className="container-fluid">
          <Link href="/" legacyBehavior>
            <a className="navbar-brand text-white fw-bold">
              EfarmerKE Admin
            </a>
          </Link>
        </div>
      </nav>

      {/* MAIN */}
      <main className="container py-5">
        <h2 className="mb-4 text-primary fw-bold">Admin Dashboard</h2>

        <div className="row g-4">
          {cardData.map((card) => (
            <div key={card.title} className="col-md-4">
              <div className="card h-100 shadow-sm">
                <div className="card-body d-flex flex-column">
                  <h5 className="card-title fw-semibold">{card.title}</h5>
                  <p className="card-text flex-grow-1">{card.text}</p>

                  <Link href={card.href} legacyBehavior>
                    <a className={`btn ${card.btnClass}`}>
                      {card.btnText}
                    </a>
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>

      {/* FOOTER */}
      <footer className="text-center py-3" style={{ backgroundColor: '#001f3f' }}>
        <p className="mb-0 text-white">© 2025 EfarmerKE</p>
      </footer>
    </>
  )
}
